'use client';

import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Lock, ShieldCheck } from 'lucide-react';
import {
  ApiError,
  EMPTY_HABIT,
  HABIT_FREQUENCY_OPTIONS,
  HABIT_KIND_OPTIONS,
  HABIT_LIMITS,
  HABIT_SEND_STATUS_LABEL,
  WEEKDAY_SHORT,
  groupHabitsApi,
  habitInputError,
  habitInputFromTemplate,
  habitSendConsistency,
  type HabitFrequency,
  type HabitInput,
  type HabitKind,
  type HabitTemplate,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { Button } from '@/components/ui/button';
import { Checkbox, Segmented, Switch } from '@/components/ui/selection';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export const groupHabitsKey = (groupId: string) => [...orgKeys.all(groupId), 'habits'] as const;
const recipientsKey = (groupId: string, id: string) =>
  [...groupHabitsKey(groupId), id, 'recipients'] as const;
const statusKey = (groupId: string, id: string) =>
  [...groupHabitsKey(groupId), id, 'status'] as const;

const WEEKDAY_NAME: Record<number, string> = {
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
  7: 'Domingo',
};

const DEFAULT_REMINDER = '19:00';

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/** O formulário guarda os números como texto: dá para apagar e digitar de novo. */
interface Draft {
  name: string;
  emoji: string | null;
  kind: HabitKind;
  target: string;
  unit: string;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: string;
  reminder: boolean;
  reminderTime: string;
}

function draftOf(input: HabitInput): Draft {
  return {
    name: input.name,
    emoji: input.emoji ?? null,
    kind: input.kind,
    target: input.target == null ? '' : String(input.target),
    unit: input.unit ?? '',
    frequency: input.frequency,
    weekdays: input.weekdays ?? [],
    timesPerWeek: input.timesPerWeek == null ? '3' : String(input.timesPerWeek),
    reminder: Boolean(input.reminderTime),
    reminderTime: input.reminderTime ?? DEFAULT_REMINDER,
  };
}

const toInt = (s: string): number | null => (s.trim() === '' ? null : Number(s));

function inputOf(d: Draft): HabitInput {
  const counted = d.kind !== 'BOOLEAN';
  return {
    name: d.name.trim(),
    emoji: d.emoji,
    kind: d.kind,
    target: counted ? toInt(d.target) : null,
    unit: d.kind === 'COUNT' ? d.unit.trim() || null : d.kind === 'DURATION' ? 'min' : null,
    frequency: d.frequency,
    weekdays: d.frequency === 'WEEKDAYS' ? [...d.weekdays].sort((a, b) => a - b) : [],
    timesPerWeek: d.frequency === 'TIMES_PER_WEEK' ? toInt(d.timesPerWeek) : null,
    reminderTime: d.reminder ? d.reminderTime : null,
  };
}

type Step = 'edit' | 'pick' | 'sent';

/**
 * O painel lateral de hábitos (#390, Pn-34b e o estado "Enviado" da Pn-34):
 * personalizar, escolher quem recebe e ver o envio. Modelo da biblioteca
 * padrão ou hábito próprio vira modelo da comunidade antes de ir: a API só
 * manda modelo da comunidade.
 */
export function HabitEditor({
  groupId,
  template,
  onClose,
}: {
  groupId: string;
  /** Nulo = "Hábito próprio", do zero. */
  template: HabitTemplate | null;
  onClose: () => void;
}) {
  const ids = useId();
  const qc = useQueryClient();
  const [saved, setSaved] = useState<HabitTemplate | null>(
    template?.source === 'community' ? template : null,
  );
  const [d, setD] = useState<Draft>(() =>
    draftOf(template ? habitInputFromTemplate(template) : EMPTY_HABIT),
  );
  const [dirty, setDirty] = useState(false);
  const [step, setStep] = useState<Step>('edit');
  const [tried, setTried] = useState(false);
  const [apagando, setApagando] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((old) => ({ ...old, [k]: v }));
    setDirty(true);
  };

  const input = inputOf(d);
  const problem = habitInputError(input);
  const refreshList = () => void qc.invalidateQueries({ queryKey: groupHabitsKey(groupId) });

  /** Grava o que está na tela: cria na comunidade ou atualiza o modelo dela. */
  const persist = async (): Promise<HabitTemplate> => {
    if (saved && !dirty) return saved;
    const tpl = saved
      ? await groupHabitsApi.update(groupId, saved.id, input)
      : await groupHabitsApi.create(groupId, input);
    setSaved(tpl);
    setDirty(false);
    refreshList();
    return tpl;
  };

  const salvar = useMutation({
    mutationFn: persist,
    onSuccess: () => toast('Hábito salvo na comunidade'),
    onError: (err) => toast(apiMessage(err, 'Não deu para salvar o hábito agora.')),
  });
  const preparar = useMutation({
    mutationFn: persist,
    onSuccess: () => setStep('pick'),
    onError: (err) => toast(apiMessage(err, 'Não deu para salvar o hábito agora.')),
  });
  const apagar = useMutation({
    mutationFn: () => groupHabitsApi.remove(groupId, saved!.id),
    onSuccess: () => {
      toast('Hábito apagado. Quem já recebeu continua com ele.');
      refreshList();
      onClose();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para apagar agora.')),
  });

  const tentar = (m: { mutate: () => void }) => {
    setTried(true);
    if (!problem) m.mutate();
  };

  if (step === 'pick' && saved) {
    return (
      <RecipientsStep
        groupId={groupId}
        template={saved}
        onBack={() => setStep('edit')}
        onSent={() => {
          refreshList();
          setStep('sent');
        }}
      />
    );
  }
  if (step === 'sent' && saved) {
    return <SentStep groupId={groupId} template={saved} onBack={() => setStep('edit')} />;
  }

  const fromLibrary = template?.source === 'library' && !saved;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {fromLibrary && (
          <p className="rounded-xl bg-muted p-3 text-[13px] text-muted-foreground">
            Da biblioteca padrão. Ajuste o que quiser: ao salvar ou enviar, ele vira um hábito da
            comunidade.
          </p>
        )}
        {saved && saved.sentCount > 0 && (
          <button
            type="button"
            onClick={() => setStep('sent')}
            className="flex min-h-11 w-full items-center justify-between rounded-xl bg-muted px-3 text-sm font-semibold"
          >
            {saved.sentCount === 1
              ? 'Enviado para 1 aluno'
              : `Enviado para ${saved.sentCount} alunos`}
            <span className="text-primary-text">Ver envio</span>
          </button>
        )}

        <div className="space-y-1.5">
          <label htmlFor={`${ids}-nome`} className="text-sm font-semibold">
            Nome
          </label>
          <Input
            id={`${ids}-nome`}
            value={d.name}
            maxLength={HABIT_LIMITS.name}
            placeholder="Ex.: Alongar 10 min"
            onChange={(e) => set('name', e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-sm font-semibold">Tipo</span>
          <Segmented
            label="Tipo"
            options={HABIT_KIND_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            value={d.kind}
            onChange={(v) => set('kind', v)}
          />
          <p className="text-xs text-muted-foreground">
            {HABIT_KIND_OPTIONS.find((o) => o.value === d.kind)?.hint}
          </p>
        </div>

        {d.kind !== 'BOOLEAN' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={`${ids}-meta`} className="text-sm font-semibold">
                {d.kind === 'DURATION' ? 'Meta do dia (min)' : 'Meta do dia'}
              </label>
              <Input
                id={`${ids}-meta`}
                type="number"
                inputMode="numeric"
                min={1}
                max={HABIT_LIMITS.target}
                value={d.target}
                onChange={(e) => set('target', e.target.value)}
              />
            </div>
            {d.kind === 'COUNT' && (
              <div className="space-y-1.5">
                <label htmlFor={`${ids}-unidade`} className="text-sm font-semibold">
                  Unidade
                </label>
                <Input
                  id={`${ids}-unidade`}
                  value={d.unit}
                  maxLength={HABIT_LIMITS.unit}
                  placeholder="copos"
                  onChange={(e) => set('unit', e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <span className="text-sm font-semibold">Frequência</span>
          <Segmented
            label="Frequência"
            options={HABIT_FREQUENCY_OPTIONS}
            value={d.frequency}
            onChange={(v) => set('frequency', v)}
          />
          {d.frequency === 'WEEKDAYS' && (
            <div role="group" aria-label="Dias da semana" className="flex gap-1.5 pt-1">
              {WEEKDAY_SHORT.map((w) => {
                const on = d.weekdays.includes(w.value);
                return (
                  <button
                    key={w.value}
                    type="button"
                    aria-pressed={on}
                    aria-label={WEEKDAY_NAME[w.value]}
                    onClick={() =>
                      set(
                        'weekdays',
                        on ? d.weekdays.filter((x) => x !== w.value) : [...d.weekdays, w.value],
                      )
                    }
                    className={cn(
                      'h-10 min-w-0 flex-1 rounded-chip text-sm font-semibold',
                      on ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          )}
          {d.frequency === 'TIMES_PER_WEEK' && (
            <div className="flex items-center gap-2 pt-1">
              <Input
                id={`${ids}-vezes`}
                type="number"
                inputMode="numeric"
                min={1}
                max={7}
                className="w-20"
                value={d.timesPerWeek}
                onChange={(e) => set('timesPerWeek', e.target.value)}
              />
              <label htmlFor={`${ids}-vezes`} className="text-sm">
                vezes por semana
              </label>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span>
              <b className="block text-sm">Sugerir lembrete</b>
              <span className="block text-xs text-muted-foreground">
                o aluno aceita, muda a hora ou tira
              </span>
            </span>
            <Switch
              label="Sugerir lembrete"
              checked={d.reminder}
              onCheckedChange={(v) => set('reminder', v)}
            />
          </div>
          {d.reminder && (
            <Input
              type="time"
              aria-label="Hora do lembrete"
              className="w-32"
              value={d.reminderTime}
              onChange={(e) => set('reminderTime', e.target.value || DEFAULT_REMINDER)}
            />
          )}
        </div>

        {tried && problem && (
          <p role="alert" className="text-sm text-danger">
            {problem}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {saved && (
          <Button variant="danger" size="xs" onClick={() => setApagando(true)}>
            Apagar
          </Button>
        )}
        <span className="flex-1" />
        <Button
          variant="secondary"
          size="xs"
          disabled={salvar.isPending || (Boolean(saved) && !dirty)}
          onClick={() => tentar(salvar)}
        >
          {saved ? 'Salvar' : 'Salvar na comunidade'}
        </Button>
        <Button size="xs" disabled={preparar.isPending} onClick={() => tentar(preparar)}>
          Enviar para alunos
        </Button>
      </div>

      <ConfirmDialog
        open={apagando}
        onOpenChange={setApagando}
        title="Apagar este hábito?"
        description="Sai da biblioteca da comunidade. Quem já recebeu continua com o hábito."
        confirmLabel="Apagar"
        pendingLabel="Apagando..."
        pending={apagar.isPending}
        onConfirm={() => apagar.mutate()}
      />
    </div>
  );
}

/** "Enviar para alunos": quem acompanha, com "Todos" e quem já tem. */
function RecipientsStep({
  groupId,
  template,
  onBack,
  onSent,
}: {
  groupId: string;
  template: HabitTemplate;
  onBack: () => void;
  onSent: () => void;
}) {
  const [sel, setSel] = useState<string[]>([]);
  const pessoas = useQuery({
    queryKey: recipientsKey(groupId, template.id),
    queryFn: () => groupHabitsApi.recipients(groupId, template.id),
  });
  const livres = (pessoas.data ?? []).filter((p) => !p.alreadyHas);
  const todos = livres.length > 0 && livres.every((p) => sel.includes(p.membershipId));

  const enviar = useMutation({
    mutationFn: () => groupHabitsApi.send(groupId, template.id, sel),
    onSuccess: (r) => {
      toast(r.sent === 1 ? 'Hábito enviado para 1 aluno' : `Hábito enviado para ${r.sent} alunos`);
      onSent();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para enviar agora.')),
  });

  const toggle = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <b className="block">{template.name}</b>
          <span className="text-[13px] text-muted-foreground">
            {[template.targetLabel, template.frequencyLabel].filter(Boolean).join(' · ')}
          </span>
        </div>
        {pessoas.isPending ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : pessoas.isError ? (
          <ErrorState
            message={apiMessage(pessoas.error, 'Não deu para carregar os alunos agora.')}
            onRetry={() => void pessoas.refetch()}
          />
        ) : pessoas.data.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Ninguém para receber ainda: só vão alunos que você acompanha.
          </p>
        ) : (
          <>
            <div className="flex min-h-11 items-center gap-3 border-b border-border pb-2">
              <Checkbox
                label="Todos"
                checked={todos}
                onCheckedChange={(on) => setSel(on ? livres.map((p) => p.membershipId) : [])}
              />
              <span className="flex-1 text-sm font-semibold">Todos</span>
              <span className="text-xs text-muted-foreground">
                {sel.length} de {livres.length}
              </span>
            </div>
            <ul aria-label="Alunos" className="space-y-1">
              {pessoas.data.map((p) => (
                <li key={p.membershipId} className="flex min-h-11 items-center gap-3">
                  {p.alreadyHas ? (
                    <span className="flex h-6 w-6 items-center justify-center text-muted-foreground">
                      <Lock aria-hidden className="h-4 w-4" />
                    </span>
                  ) : (
                    <Checkbox
                      label={p.name}
                      checked={sel.includes(p.membershipId)}
                      onCheckedChange={() => toggle(p.membershipId)}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                  {p.alreadyHas && <span className="text-xs text-muted-foreground">já tem</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="text-xs text-muted-foreground">
          Cada aluno aceita, ajusta ou recusa no app. A recusa só aparece aqui como
          &quot;recusou&quot;.
        </p>
      </div>
      <div className="flex shrink-0 gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="secondary" size="xs" onClick={onBack}>
          Voltar
        </Button>
        <span className="flex-1" />
        <Button
          size="xs"
          disabled={sel.length === 0 || enviar.isPending}
          onClick={() => enviar.mutate()}
        >
          {sel.length === 1 ? 'Enviar para 1 aluno' : `Enviar para ${sel.length} alunos`}
        </Button>
      </div>
    </div>
  );
}

/** O estado "Enviado" (Pn-34): quem recebeu, o que fez e a constância de quem libera. */
function SentStep({
  groupId,
  template,
  onBack,
}: {
  groupId: string;
  template: HabitTemplate;
  onBack: () => void;
}) {
  const st = useQuery({
    queryKey: statusKey(groupId, template.id),
    queryFn: () => groupHabitsApi.status(groupId, template.id),
  });
  const n = st.data?.rows.length ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {st.isPending ? (
          <Skeleton className="h-48 rounded-xl" />
        ) : st.isError ? (
          <ErrorState
            message={apiMessage(st.error, 'Não deu para carregar o envio agora.')}
            onRetry={() => void st.refetch()}
          />
        ) : (
          <>
            <div>
              <h3 className="font-display text-lg font-bold">
                {n === 1 ? 'Enviado para 1 aluno' : `Enviado para ${n} alunos`}
              </h3>
              <span className="text-[13px] text-muted-foreground">{template.name}</span>
            </div>
            {st.data.averagePercent != null && (
              <p className="rounded-xl bg-muted p-3 text-sm">
                <b className="font-display text-xl tabular-nums">{`${st.data.averagePercent}%`}</b>{' '}
                <span className="text-muted-foreground">
                  constância média de quem compartilha Hábitos
                </span>
              </p>
            )}
            <div className="overflow-x-auto rounded-xl border border-subtle">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle bg-card text-left text-xs text-muted-foreground">
                    <th className="p-2.5 font-medium">Aluno</th>
                    <th className="p-2.5 font-medium">Estado</th>
                    <th className="p-2.5 font-medium">Na semana</th>
                  </tr>
                </thead>
                <tbody>
                  {st.data.rows.map((r, i) => (
                    <tr
                      key={r.membershipId ?? `${r.name}-${i}`}
                      className="border-b border-subtle last:border-0"
                    >
                      <td className="p-2.5 font-semibold">{r.name}</td>
                      <td className="p-2.5 text-muted-foreground">
                        {HABIT_SEND_STATUS_LABEL[r.status]}
                      </td>
                      <td className="p-2.5 tabular-nums">{habitSendConsistency(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li className="flex gap-2">
                <ShieldCheck aria-hidden className="h-4 w-4 shrink-0" />A constância só aparece de
                quem libera Hábitos para você.
              </li>
              <li className="flex gap-2">
                <ShieldCheck aria-hidden className="h-4 w-4 shrink-0" />
                Cada leitura fica registrada para a pessoa ver quem olhou.
              </li>
            </ul>
          </>
        )}
      </div>
      <div className="flex shrink-0 gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="secondary" size="xs" onClick={onBack}>
          Editar hábito
        </Button>
      </div>
    </div>
  );
}
