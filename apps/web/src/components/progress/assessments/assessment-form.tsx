'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_INPUT_FIELDS,
  ASSESSMENT_SECTIONS,
  ApiError,
  SECTION_HINT,
  SECTION_LABEL,
  assessmentDay,
  assessmentInputFrom,
  assessmentKeys,
  assessmentsApi,
  filledFormSections,
  measureError,
  requestedProgress,
  teamAssessmentsApi,
  type AssessmentForm as FormValues,
  type AssessmentRequest,
  type AssessmentSection,
} from '@fatia/api-client';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/utils';

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] ?? 'A equipe';

/**
 * "Nova avaliação" (Al-G3) e a avaliação pedida pela equipe (Al-G3b), #383.
 *
 * Cinco seções recolhíveis, todas opcionais, com o contador N/5. Os campos
 * são digitáveis (vírgula ou ponto), com a faixa de cada medida conferida na
 * hora. No pedido, as seções e as métricas próprias pedidas vêm primeiro, com
 * o N/3, e "Enviar para a Helena" conclui o pedido.
 */
/** O que a tela precisa do pedido: o do aluno ou o da tabela da equipe. */
type RequestLike = Pick<
  AssessmentRequest,
  'id' | 'sections' | 'customMetrics' | 'requestedByName' | 'dueOn'
> & { groupName?: string };

export function AssessmentForm({
  request,
  team,
}: {
  request?: RequestLike;
  /**
   * "Registrar junto" (Pn-05b): a equipe preenche com a pessoa ao lado, e a
   * avaliação espera o aceite dela no app.
   */
  team?: { membershipId: string; firstName: string; onDone: () => void };
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormValues>({});
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [takenOn, setTakenOn] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const asked = useMemo(() => new Set<AssessmentSection>(request?.sections ?? []), [request]);
  const [open, setOpen] = useState<Set<AssessmentSection>>(
    () => new Set(request ? request.sections : ['WEIGHT_HEIGHT']),
  );

  const filled = filledFormSections(form);
  const progress = request ? requestedProgress(request, form, custom) : null;
  const { input, errors, empty } = assessmentInputFrom(form, custom);
  const hasErrors = Object.keys(errors).length > 0;
  const who = request ? firstName(request.requestedByName) : null;

  const save = useMutation({
    mutationFn: () => {
      const body = { ...input, takenOn, notes: notes.trim() || undefined };
      if (team) {
        return teamAssessmentsApi.record(team.membershipId, { ...body, requestId: request?.id });
      }
      return request ? assessmentsApi.submit(request.id, body) : assessmentsApi.create(body);
    },
    onSuccess: async (a) => {
      if (team) {
        await qc.invalidateQueries({ queryKey: ['community', 'org'] });
        team.onDone();
        return;
      }
      await qc.invalidateQueries({ queryKey: assessmentKeys.all });
      await qc.invalidateQueries({ queryKey: ['progress'] });
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/progress/assessments/${a.id}`);
    },
  });

  const toggle = (s: AssessmentSection) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const sectionsInOrder = request
    ? [
        ...ASSESSMENT_SECTIONS.filter((s) => asked.has(s)),
        ...ASSESSMENT_SECTIONS.filter((s) => !asked.has(s)),
      ]
    : ASSESSMENT_SECTIONS;

  const renderSection = (s: AssessmentSection) => {
    const isOpen = open.has(s);
    const done = filled.includes(s);
    const fields = ASSESSMENT_INPUT_FIELDS.filter((f) => f.section === s);
    return (
      <section key={s} className="rounded-card bg-card">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => toggle(s)}
          className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left"
        >
          <span
            aria-hidden
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
              done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            <Icon name={done ? 'check' : 'plus'} size={14} />
          </span>
          <span className="flex-1 font-bold">{SECTION_LABEL[s]}</span>
          {request && asked.has(s) && (
            <span className="rounded-chip bg-[hsl(var(--warning)/0.15)] px-2 py-0.5 text-[11px] font-bold text-warning">
              pedida
            </span>
          )}
          <Icon
            name="chevD"
            size={18}
            className={cn('text-muted-foreground transition-transform', isOpen && 'rotate-180')}
          />
        </button>
        {isOpen && (
          <div className="flex flex-col gap-3 px-4 pb-4">
            <p className="text-[13px] text-muted-foreground">{SECTION_HINT[s]}</p>
            <div className="grid grid-cols-2 gap-3">
              {fields.map((f) => {
                const err = touched[f.key] ? measureError(f, form[f.key]) : null;
                return (
                  <label key={f.key} className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-semibold text-muted-foreground">
                      {f.label}
                    </span>
                    <span className="relative">
                      <input
                        inputMode={f.integer ? 'numeric' : 'decimal'}
                        aria-label={f.label}
                        autoComplete="off"
                        value={form[f.key] ?? ''}
                        onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                        onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
                        aria-invalid={err ? true : undefined}
                        className={cn(
                          'h-11 w-full rounded-field border-[1.5px] border-transparent bg-muted pl-3 pr-14 text-base tabular-nums text-foreground focus-visible:border-primary focus-visible:outline-none',
                          err && 'border-danger',
                        )}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-muted-foreground">
                        {f.unit}
                      </span>
                    </span>
                    {err && <span className="text-[12px] font-semibold text-danger">{err}</span>}
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </section>
    );
  };

  const apiError =
    save.error instanceof ApiError
      ? save.error.message
      : save.error
        ? 'Não deu para salvar. Tente de novo.'
        : null;

  return (
    <form
      className="flex flex-col gap-3 px-4 pb-8 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(Object.fromEntries(ASSESSMENT_INPUT_FIELDS.map((f) => [f.key, true])));
        if (!hasErrors && !empty) save.mutate();
      }}
    >
      {team && (
        <Banner tone="info" title={`Registre com ${team.firstName} ao lado`}>
          {`A avaliação fica esperando ${team.firstName} confirmar no app. Sem o aceite, ela não entra no histórico nem no peso.`}
        </Banner>
      )}
      {request ? (
        <>
          {!team && (
            <Banner tone="warning" title={`${who} pediu até ${assessmentDay(request.dueOn)}`}>
              {`${who} vê só o que você enviar aqui, e só enquanto você compartilhar Corpo com ${request.groupName ?? 'a comunidade'}.`}
            </Banner>
          )}
          <div className="flex items-center justify-between pt-1">
            <h2 className="font-display text-[17px] font-semibold">
              {team ? 'Pedidas' : `Pedidas por ${who}`}
            </h2>
            <span className="text-[13px] font-bold tabular-nums text-muted-foreground">
              {`${progress!.done}/${progress!.total}`}
            </span>
          </div>
          {request.customMetrics.length > 0 && (
            <section className="flex flex-col gap-3 rounded-card bg-card p-4">
              {request.customMetrics.map((m) => (
                <label key={m.id} className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-muted-foreground">{m.name}</span>
                  <span className="relative">
                    <input
                      inputMode="decimal"
                      aria-label={m.name}
                      value={custom[m.id] ?? ''}
                      onChange={(e) => setCustom((c) => ({ ...c, [m.id]: e.target.value }))}
                      className="h-11 w-full rounded-field border-[1.5px] border-transparent bg-muted pl-3 pr-14 text-base tabular-nums focus-visible:border-primary focus-visible:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-muted-foreground">
                      {m.unit}
                    </span>
                  </span>
                  {errors[m.id] && (
                    <span className="text-[12px] font-semibold text-danger">{errors[m.id]}</span>
                  )}
                </label>
              ))}
            </section>
          )}
          {sectionsInOrder.filter((s) => asked.has(s)).map(renderSection)}
          <h2 className="pt-2 font-display text-[17px] font-semibold">Opcionais</h2>
          {sectionsInOrder.filter((s) => !asked.has(s)).map(renderSection)}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-muted-foreground">
              Tudo é opcional. Preencha só o que mediu.
            </p>
            <span className="text-[13px] font-bold tabular-nums text-muted-foreground">
              {`${filled.length}/5`}
            </span>
          </div>
          {sectionsInOrder.map(renderSection)}
        </>
      )}

      <section className="grid grid-cols-1 gap-3 rounded-card bg-card p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-muted-foreground">Data</span>
          <input
            type="date"
            value={takenOn}
            max={todayIso()}
            onChange={(e) => setTakenOn(e.target.value || todayIso())}
            className="h-11 rounded-field bg-muted px-3 text-base text-foreground"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-muted-foreground">Observações</span>
          <input
            value={notes}
            maxLength={1000}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: medida pela manhã"
            className="h-11 rounded-field bg-muted px-3 text-base text-foreground placeholder:text-faint"
          />
        </label>
      </section>

      {apiError && <Banner tone="danger" title={apiError} />}
      {empty && Object.keys(touched).length > 0 && (
        <p className="text-[13px] font-semibold text-danger">Preencha ao menos uma medida.</p>
      )}

      <Button type="submit" size="xl" full disabled={save.isPending}>
        {save.isPending
          ? 'Salvando...'
          : team
            ? `Registrar para ${team.firstName} confirmar`
            : request
              ? `Enviar para ${who}`
              : 'Salvar avaliação'}
      </Button>
    </form>
  );
}
