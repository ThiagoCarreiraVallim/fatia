'use client';

import { surface } from '@fatia/design';
import { PageDiscardGuard } from '@/components/ui/page-discard-guard';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_INPUT_FIELDS,
  ASSESSMENT_SECTIONS,
  ApiError,
  BODY_SECTIONS,
  SECTION_LABEL,
  assessmentDay,
  assessmentInputFrom,
  assessmentKeys,
  assessmentsApi,
  filledFormSections,
  initialsOf,
  measureError,
  requestedProgress,
  requestedRows,
  sectionSummary,
  teamAssessmentsApi,
  type AssessmentField,
  type AssessmentForm as FormValues,
  type AssessmentRequest,
  type AssessmentSection,
} from '@fatia/api-client';
import { TopBarActions } from '@/components/layout/app-top-bar';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/utils';

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] ?? 'A equipe';

/** O que a tela precisa do pedido: o do aluno ou o da tabela da equipe. */
type RequestLike = Pick<
  AssessmentRequest,
  'id' | 'sections' | 'customMetrics' | 'requestedByName' | 'dueOn'
> & { groupName?: string };

const inputCls = (err: boolean) =>
  cn(
    'h-[52px] w-full rounded-field border-[1.5px] border-transparent bg-muted px-4 text-base tabular-nums text-foreground placeholder:text-faint focus-visible:border-primary focus-visible:outline-none',
    err && 'border-danger',
  );

/**
 * "Nova avaliação" (Al-G3) e a avaliação pedida pela equipe (Al-G3b), #383.
 *
 * Seções em acordeão, uma aberta por vez, como a prancha: Básico,
 * Circunferências, Dobras, Bioimpedância e Pressão e FC (o contador N/5), e
 * os testes como sexta, opcional. A linha de cada seção mostra o que já foi
 * preenchido. Os campos são digitáveis (vírgula ou ponto), com a faixa
 * conferida ao sair do campo. No pedido, o bloco "Pedidas pela Helena" vem
 * primeiro, com as métricas próprias e os testes em linha.
 */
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
  const [today] = useState(todayIso);
  const [takenOn, setTakenOn] = useState(today);
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const askedBody = (request?.sections ?? []).filter((s) => s !== 'TESTS');
  const rows = request ? requestedRows(request) : [];
  const [open, setOpen] = useState<AssessmentSection | null>(
    request ? (askedBody[0] ?? null) : 'WEIGHT_HEIGHT',
  );

  const filled = filledFormSections(form);
  const bodyFilled = filled.filter((s) => BODY_SECTIONS.includes(s)).length;
  const progress = request ? requestedProgress(request, form, custom) : null;
  const { input, errors, empty } = assessmentInputFrom(form, custom);
  const hasErrors = Object.keys(errors).length > 0;
  const who = request ? firstName(request.requestedByName) : null;

  const dirty =
    takenOn !== today ||
    notes !== '' ||
    Object.values(form).some(Boolean) ||
    Object.values(custom).some(Boolean);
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

  const fieldError = (f: AssessmentField & { key: keyof FormValues }) =>
    touched[f.key] || tried ? measureError(f, form[f.key]) : null;

  const renderSection = (s: AssessmentSection) => {
    const isOpen = open === s;
    const done = filled.includes(s);
    const fields = ASSESSMENT_INPUT_FIELDS.filter((f) => f.section === s);
    return (
      <section
        key={s}
        className={cn(
          surface.card,
          'transition-shadow',
          isOpen && 'shadow-[inset_0_0_0_1.5px_hsl(var(--border-strong))]',
        )}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setOpen(isOpen ? null : s)}
          className="flex min-h-[68px] w-full items-center gap-4 px-4 text-left"
        >
          <span
            aria-hidden
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
              done ? 'bg-primary text-primary-foreground' : 'border-2 border-border-strong',
            )}
          >
            {done && <Icon name="check" size={14} />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-bold">{SECTION_LABEL[s]}</span>
            <span className="text-[13px] text-muted-foreground">{sectionSummary(s, form)}</span>
          </span>
          <Icon
            name="chevD"
            size={18}
            className={cn(
              'shrink-0 text-muted-foreground transition-transform duration-200',
              isOpen && 'rotate-180',
            )}
          />
        </button>
        {isOpen && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-3 gap-y-3 px-4 pb-4">
            {fields.map((f) => {
              const err = fieldError(f);
              return (
                <label key={f.key} className="flex flex-col gap-2">
                  <span className="text-[13px] font-semibold text-muted-foreground">
                    {`${f.label} (${f.unit})`}
                  </span>
                  <input
                    inputMode={f.integer ? 'numeric' : 'decimal'}
                    aria-label={f.label}
                    autoComplete="off"
                    placeholder="—"
                    value={form[f.key] ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
                    aria-invalid={err ? true : undefined}
                    className={inputCls(!!err)}
                  />
                  {err && <span className="text-[12px] font-semibold text-danger">{err}</span>}
                </label>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  /** Uma linha do bloco pedido: nome e dica à esquerda, o campo à direita (Al-G3b). */
  const requestRow = (p: {
    id: string;
    label: string;
    hint?: string;
    unit: string;
    value: string;
    onChange: (v: string) => void;
    error: string | null;
    integer?: boolean;
  }) => (
    <div key={p.id} className="flex items-center gap-3 border-t border-border py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold">{p.label}</p>
        {p.hint && <p className="text-[12px] text-muted-foreground">{p.hint}</p>}
        {p.error && <p className="text-[12px] font-semibold text-danger">{p.error}</p>}
      </div>
      <input
        inputMode={p.integer ? 'numeric' : 'decimal'}
        aria-label={p.label}
        autoComplete="off"
        placeholder={p.unit}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        className={cn(inputCls(!!p.error), 'h-11 w-24 text-center')}
      />
    </div>
  );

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
        setTried(true);
        if (!hasErrors && !empty && !save.isPending) save.mutate();
      }}
    >
      {!team && <PageDiscardGuard dirty={dirty && !save.isPending && !save.isSuccess} />}
      {!team && (
        <TopBarActions>
          <span
            className="px-1 text-[13px] font-semibold tabular-nums text-muted-foreground"
            aria-label={`${bodyFilled} de 5 seções`}
          >
            {`${bodyFilled}/5`}
          </span>
        </TopBarActions>
      )}

      {team && (
        <Banner tone="info" title={`Registre com ${team.firstName} ao lado`}>
          {`A avaliação fica esperando ${team.firstName} confirmar no app. Sem o aceite, ela não entra no histórico nem no peso.`}
        </Banner>
      )}

      {request ? (
        <>
          {!team && (
            <div className="flex items-center gap-3 rounded-card bg-[hsl(var(--warning)/0.14)] px-4 py-3.5">
              <span
                aria-hidden
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-info/25 text-[11px] font-bold text-info"
              >
                {initialsOf(request.requestedByName ?? 'Equipe')}
              </span>
              <div className="min-w-0">
                <p className="font-bold">{`Pedida pela ${who} · até ${assessmentDay(request.dueOn)}`}</p>
                <p className="text-[13px] text-muted-foreground">
                  Ela vê só o que você enviar aqui, enquanto você compartilhar Corpo.
                </p>
              </div>
            </div>
          )}
          <section className="flex flex-col gap-2 rounded-card border-[1.5px] border-[hsl(var(--warning)/0.8)] p-4">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-[15px] font-bold">{team ? 'Pedidas' : `Pedidas pela ${who}`}</h2>
              <span className="text-[13px] font-semibold tabular-nums text-muted-foreground">
                {`${progress!.done}/${progress!.total}`}
              </span>
            </div>
            {rows.map((f) =>
              requestRow({
                id: f.key,
                label: f.label,
                hint: f.hint,
                unit: f.unit,
                integer: f.integer,
                value: form[f.key] ?? '',
                onChange: (v) => setForm((x) => ({ ...x, [f.key]: v })),
                error: tried ? measureError(f, form[f.key]) : null,
              }),
            )}
            {request.customMetrics.map((m) =>
              requestRow({
                id: m.id,
                label: m.name,
                unit: m.unit,
                value: custom[m.id] ?? '',
                onChange: (v) => setCustom((c) => ({ ...c, [m.id]: v })),
                error: errors[m.id] ?? null,
              }),
            )}
            {askedBody.length > 0 && (
              <div className="flex flex-col gap-2 pt-1">{askedBody.map(renderSection)}</div>
            )}
          </section>
          <p className="pt-1 text-[13px] text-muted-foreground">
            Também pode enviar o resto, se quiser. Tudo opcional.
          </p>
          {ASSESSMENT_SECTIONS.filter((s) => !request.sections.includes(s)).map(renderSection)}
        </>
      ) : (
        <>
          <p className="text-[13px] text-muted-foreground">
            Tudo opcional. Toque numa seção para abrir.
          </p>
          {ASSESSMENT_SECTIONS.map(renderSection)}
        </>
      )}

      <section className={`grid grid-cols-1 gap-3 ${surface.card} p-4 sm:grid-cols-2`}>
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
      {empty && tried && (
        <p className="text-[13px] font-semibold text-danger">Preencha ao menos uma medida.</p>
      )}

      <Button type="submit" size="xl" full disabled={save.isPending}>
        {save.isPending
          ? 'Salvando...'
          : team
            ? `Registrar para ${team.firstName} confirmar`
            : request
              ? `Enviar para a ${who}`
              : 'Salvar avaliação'}
      </Button>
    </form>
  );
}
