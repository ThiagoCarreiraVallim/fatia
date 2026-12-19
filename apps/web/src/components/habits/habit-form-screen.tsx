'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ApiError,
  DEFAULT_REMINDER_TIME,
  HABIT_FREQUENCY_OPTIONS,
  HABIT_KIND_OPTIONS,
  HABIT_LIMITS,
  WEEKDAY_SHORT,
  habitAmountLabel,
  habitFormMode,
  habitInputError,
  habitInputForSave,
  habitInputFromLibrary,
  habitTargetStep,
  habitsApi,
  initialHabitInput,
  parseTargetText,
  toggleWeekday,
  withHabitKind,
  type Habit,
  type HabitFormMode,
  type HabitInput,
  type LibraryHabit,
} from '@fatia/api-client';
import { useTopBarTitle } from '@/components/layout/app-top-bar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Segmented, Switch } from '@/components/ui/selection';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { WEEK_KEY } from '@/components/week/week-screen';
import { HABITS_KEY, HABIT_LIBRARY_KEY } from './habits-screen';

const WEEKDAY_NAME = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const label = 'text-sm font-semibold text-muted-foreground';

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

/**
 * Criar, editar ou aceitar com ajuste um hábito (pranchas Al-S2b, S2c e S2d,
 * #390): a biblioteca em chips, nome, tipo, meta com − e + (e digitável),
 * frequência e lembrete. O da equipe mostra de quem veio, "Aceitar hábito" e
 * "Recusar".
 */
export function HabitFormScreen({
  id,
  from,
  accept,
}: {
  id?: string;
  from?: string;
  accept?: string;
}) {
  const mode = habitFormMode({ id, accept });
  const habit = useQuery({
    queryKey: ['habits', 'one', id],
    queryFn: () => habitsApi.get(id!),
    enabled: Boolean(id),
  });
  const library = useQuery({
    queryKey: HABIT_LIBRARY_KEY,
    queryFn: habitsApi.library,
    enabled: !id,
  });
  const ready = id ? Boolean(habit.data) : Boolean(library.data) || library.isError;
  const pendingFromTeam = mode === 'accept' || habit.data?.status === 'PENDING';
  useTopBarTitle(
    habit.data?.from && pendingFromTeam
      ? `Hábito da ${firstName(habit.data.from.name)}`
      : id
        ? 'Hábito'
        : 'Novo hábito',
  );

  if (id && habit.isError) {
    return (
      <div className="px-4 pt-2">
        <ErrorState message="Não deu para abrir o hábito." onRetry={() => void habit.refetch()} />
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="px-4 pt-2">
        <Skeleton className="h-[520px] rounded-card" />
      </div>
    );
  }
  return (
    <HabitForm
      id={id}
      mode={pendingFromTeam && id ? 'accept' : mode}
      habit={habit.data ?? null}
      library={id ? [] : (library.data ?? [])}
      initial={initialHabitInput({ habit: habit.data, library: library.data, from })}
    />
  );
}

function HabitForm({
  id,
  mode,
  habit,
  library,
  initial,
}: {
  id?: string;
  mode: HabitFormMode;
  habit: Habit | null;
  library: readonly LibraryHabit[];
  initial: HabitInput;
}) {
  const ids = useId();
  const router = useRouter();
  const qc = useQueryClient();
  const [input, setInput] = useState<HabitInput>(initial);
  const [targetText, setTargetText] = useState(
    initial.target == null ? '' : String(initial.target),
  );
  const [timesText, setTimesText] = useState(String(initial.timesPerWeek ?? 3));
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [declining, setDeclining] = useState(false);

  const done = () => {
    void qc.invalidateQueries({ queryKey: HABITS_KEY });
    void qc.invalidateQueries({ queryKey: WEEK_KEY });
    router.push('/habits');
  };
  const save = useMutation({
    mutationFn: (i: HabitInput) => {
      const body = habitInputForSave(i);
      if (mode === 'accept') return habitsApi.accept(id!, body);
      if (mode === 'edit') {
        const patch: Partial<HabitInput> = { ...body };
        delete patch.libraryKey;
        return habitsApi.update(id!, patch);
      }
      return habitsApi.create(body);
    },
    onSuccess: () => {
      toast(mode === 'accept' ? 'Hábito aceito' : 'Hábito salvo');
      done();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para salvar agora.')),
  });
  const remove = useMutation({
    mutationFn: () => habitsApi.remove(id!),
    onSuccess: () => {
      toast('Hábito apagado');
      done();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para apagar agora.')),
  });
  const decline = useMutation({
    mutationFn: () => habitsApi.decline(id!),
    onSuccess: () => {
      toast('Hábito recusado');
      done();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para recusar agora.')),
  });

  const set = (patch: Partial<HabitInput>) => setInput({ ...input, ...patch });
  const target = parseTargetText(targetText);
  const current: HabitInput = {
    ...input,
    target: input.kind === 'BOOLEAN' ? null : target,
    timesPerWeek: input.frequency === 'TIMES_PER_WEEK' ? parseTargetText(timesText) : null,
  };
  const problem = habitInputError(current);
  const submit = () => {
    setTried(true);
    if (!problem) save.mutate(current);
  };
  const pick = (l: LibraryHabit) => {
    const next = habitInputFromLibrary(l);
    setInput(next);
    setTargetText(next.target == null ? '' : String(next.target));
    setTimesText(String(next.timesPerWeek ?? 3));
  };
  const step = habitTargetStep(
    input.kind,
    input.kind === 'DURATION' ? 'min' : (input.unit ?? null),
  );
  const bump = (dir: 1 | -1) => {
    const base = target ?? 0;
    const next = Math.max(step, Math.min(HABIT_LIMITS.target, base + dir * step));
    setTargetText(String(next));
  };
  const unit = input.kind === 'DURATION' ? 'min' : (input.unit ?? null);

  return (
    <form
      className="flex flex-col gap-5 px-4 pb-8 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {mode === 'accept' && habit?.from && (
        <p className="flex items-center gap-3 rounded-card bg-muted px-3 py-3 text-sm">
          <span
            aria-hidden
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-info/30 text-[11px] font-bold"
          >
            {initials(habit.from.name)}
          </span>
          Da {firstName(habit.from.name)} · você pode ajustar ou recusar
        </p>
      )}

      {library.length > 0 && (
        <section aria-label="Biblioteca" className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
            Biblioteca
          </span>
          <div className="flex flex-wrap gap-1.5">
            {library.map((l) => {
              const on = input.libraryKey === l.key;
              return (
                <button
                  key={l.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(l)}
                  className={cn(
                    'min-h-11 rounded-chip px-3.5 text-sm font-semibold',
                    on ? 'bg-foreground text-background' : 'bg-card text-muted-foreground',
                  )}
                >
                  {l.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${ids}-nome`} className={label}>
          Nome
        </label>
        <Input
          id={`${ids}-nome`}
          value={input.name}
          maxLength={HABIT_LIMITS.name}
          placeholder="Ex.: Alongar 10 min"
          onChange={(e) => set({ name: e.target.value, libraryKey: null })}
        />
      </div>

      <div className="space-y-1.5">
        <span className={label}>Tipo</span>
        <Segmented
          label="Tipo"
          options={HABIT_KIND_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={input.kind}
          onChange={(k) => {
            const next = withHabitKind({ ...input, target }, k);
            setInput(next);
            setTargetText(next.target == null ? '' : String(next.target));
          }}
        />
        <p className="text-xs text-muted-foreground">
          {HABIT_KIND_OPTIONS.find((o) => o.value === input.kind)?.hint}
        </p>
      </div>

      {input.kind !== 'BOOLEAN' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor={`${ids}-meta`} className={label}>
            Meta do dia
          </label>
          <div className="flex h-12 w-[188px] items-center rounded-card bg-card px-1">
            <button
              type="button"
              aria-label="Diminuir a meta"
              onClick={() => bump(-1)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-bold"
            >
              −
            </button>
            <input
              id={`${ids}-meta`}
              inputMode="numeric"
              aria-describedby={`${ids}-meta-unidade`}
              value={targetText}
              onChange={(e) => setTargetText(e.target.value.replace(/\D/g, '').slice(0, 5))}
              className="min-h-11 min-w-0 flex-1 rounded-field bg-transparent text-center text-[15px] font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="button"
              aria-label="Aumentar a meta"
              onClick={() => bump(1)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            >
              <Icon name="plus" size={16} />
            </button>
          </div>
        </div>
      )}
      {input.kind !== 'BOOLEAN' && (
        <div className="-mt-3 flex items-center justify-end gap-2 text-xs text-muted-foreground">
          <span id={`${ids}-meta-unidade`}>
            {target ? habitAmountLabel(target, unit) : 'digite a meta'}
          </span>
          {input.kind === 'COUNT' && (
            <Input
              aria-label="Unidade"
              className="h-8 w-28 text-xs"
              value={input.unit ?? ''}
              maxLength={HABIT_LIMITS.unit}
              placeholder="unidade"
              onChange={(e) => set({ unit: e.target.value || null })}
            />
          )}
        </div>
      )}

      <div className="space-y-2">
        <span className={label}>Frequência</span>
        <Segmented
          label="Frequência"
          options={HABIT_FREQUENCY_OPTIONS}
          value={input.frequency}
          onChange={(f) => set({ frequency: f })}
        />
        {input.frequency === 'WEEKDAYS' && (
          <div
            className="flex flex-wrap justify-between gap-1.5"
            role="group"
            aria-label="Dias da semana"
          >
            {WEEKDAY_SHORT.map((d) => {
              const on = (input.weekdays ?? []).includes(d.value);
              return (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_NAME[d.value - 1]}
                  onClick={() => set({ weekdays: toggleWeekday(input.weekdays ?? [], d.value) })}
                  className={cn(
                    'min-h-11 min-w-11 rounded-full text-sm font-bold',
                    on ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground',
                  )}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        )}
        {input.frequency === 'TIMES_PER_WEEK' && (
          <div className="flex items-center gap-2">
            <Input
              aria-label="vezes por semana"
              inputMode="numeric"
              className="w-16 text-center"
              value={timesText}
              onChange={(e) => setTimesText(e.target.value.replace(/\D/g, '').slice(0, 1))}
            />
            <span className="text-sm text-muted-foreground">vezes por semana</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 rounded-card bg-card px-4 py-3.5">
        <Icon name="bell" size={20} className="shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <b className="block text-[15px]">Lembrete</b>
          <span className="text-xs text-muted-foreground">
            {input.reminderTime
              ? `${input.reminderTime} · aparece o sino na lista`
              : 'Um aviso no horário, só se ainda não estiver feito'}
          </span>
        </span>
        {input.reminderTime && (
          <Input
            type="time"
            step={300}
            aria-label="Hora do lembrete"
            className="w-[104px]"
            value={input.reminderTime}
            onChange={(e) => set({ reminderTime: e.target.value || DEFAULT_REMINDER_TIME })}
          />
        )}
        <Switch
          label="Lembrete"
          checked={Boolean(input.reminderTime)}
          onCheckedChange={(on) => set({ reminderTime: on ? DEFAULT_REMINDER_TIME : null })}
        />
      </div>

      {tried && problem && (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      )}

      <Button type="submit" size="xl" full disabled={save.isPending}>
        {mode === 'accept' ? 'Aceitar hábito' : mode === 'edit' ? 'Salvar' : 'Criar hábito'}
      </Button>
      {mode === 'accept' && (
        <Button type="button" variant="text" full onClick={() => setDeclining(true)}>
          Recusar
        </Button>
      )}
      {mode === 'edit' && (
        <Button type="button" variant="danger" full onClick={() => setDeleting(true)}>
          Apagar hábito
        </Button>
      )}

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Apagar este hábito?"
        description="As marcações e o lembrete dele saem junto."
        confirmLabel="Apagar"
        pendingLabel="Apagando..."
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
      <ConfirmDialog
        open={declining}
        onOpenChange={setDeclining}
        title="Recusar este hábito?"
        description="Ele sai da sua lista. A equipe vê só que você recusou."
        confirmLabel="Recusar"
        pendingLabel="Recusando..."
        pending={decline.isPending}
        onConfirm={() => decline.mutate()}
      />
    </form>
  );
}
