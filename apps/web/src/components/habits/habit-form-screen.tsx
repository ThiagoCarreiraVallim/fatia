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
  habitFormMode,
  habitInputError,
  habitInputForSave,
  habitsApi,
  initialHabitInput,
  parseTargetText,
  toggleWeekday,
  withHabitKind,
  type HabitFormMode,
  type HabitInput,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Segmented, Switch } from '@/components/ui/selection';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { WEEK_KEY } from '@/components/week/week-screen';
import { HABITS_KEY, HABIT_LIBRARY_KEY } from './habits-screen';

const WEEKDAY_NAME = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/**
 * Criar, editar ou aceitar com ajuste um hábito (pranchas Al-S2b, S2c e S2d,
 * #390): nome, tipo, meta digitável, frequência e lembrete. Da biblioteca
 * (`?from=<chave>`) o formulário já vem preenchido.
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
    enabled: !id && Boolean(from),
  });
  const ready = id ? Boolean(habit.data) : !from || Boolean(library.data) || library.isError;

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
        <Skeleton className="h-[420px] rounded-card" />
      </div>
    );
  }
  return (
    <HabitForm
      id={id}
      mode={mode}
      fromTeam={Boolean(habit.data?.from)}
      initial={initialHabitInput({ habit: habit.data, library: library.data, from })}
    />
  );
}

function HabitForm({
  id,
  mode,
  fromTeam,
  initial,
}: {
  id?: string;
  mode: HabitFormMode;
  fromTeam: boolean;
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

  const set = (patch: Partial<HabitInput>) => setInput({ ...input, ...patch });
  const current: HabitInput = {
    ...input,
    target: input.kind === 'BOOLEAN' ? null : parseTargetText(targetText),
    timesPerWeek: input.frequency === 'TIMES_PER_WEEK' ? parseTargetText(timesText) : null,
  };
  const problem = habitInputError(current);
  const submit = () => {
    setTried(true);
    if (!problem) save.mutate(current);
  };

  return (
    <form
      className="flex flex-col gap-5 px-4 pb-8 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {mode === 'accept' && fromTeam && (
        <p className="rounded-card bg-brand/15 p-3 text-[13px] text-brand">
          Hábito enviado pela equipe. Ajuste o que quiser antes de aceitar.
        </p>
      )}

      <div className="flex gap-2">
        <div className="w-20 space-y-1.5">
          <label htmlFor={`${ids}-emoji`} className="text-sm font-semibold">
            Emoji
          </label>
          <Input
            id={`${ids}-emoji`}
            value={input.emoji ?? ''}
            maxLength={8}
            onChange={(e) => set({ emoji: e.target.value || null })}
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor={`${ids}-nome`} className="text-sm font-semibold">
            Nome
          </label>
          <Input
            id={`${ids}-nome`}
            value={input.name}
            maxLength={HABIT_LIMITS.name}
            placeholder="Ex.: Alongar"
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-semibold">Tipo</span>
        <Segmented
          label="Tipo"
          options={HABIT_KIND_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={input.kind}
          onChange={(k) => {
            const next = withHabitKind({ ...input, target: parseTargetText(targetText) }, k);
            setInput(next);
            setTargetText(next.target == null ? '' : String(next.target));
          }}
        />
        <p className="text-xs text-muted-foreground">
          {HABIT_KIND_OPTIONS.find((o) => o.value === input.kind)?.hint}
        </p>
      </div>

      {input.kind !== 'BOOLEAN' && (
        <div className="flex gap-2">
          <div className="w-32 space-y-1.5">
            <label htmlFor={`${ids}-meta`} className="text-sm font-semibold">
              Meta do dia
            </label>
            <Input
              id={`${ids}-meta`}
              inputMode="numeric"
              value={targetText}
              onChange={(e) => setTargetText(e.target.value.replace(/\D/g, '').slice(0, 5))}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <label htmlFor={`${ids}-unidade`} className="text-sm font-semibold">
              Unidade
            </label>
            {input.kind === 'DURATION' ? (
              <Input id={`${ids}-unidade`} value="minutos" disabled />
            ) : (
              <Input
                id={`${ids}-unidade`}
                value={input.unit ?? ''}
                maxLength={HABIT_LIMITS.unit}
                placeholder="copos, páginas..."
                onChange={(e) => set({ unit: e.target.value || null })}
              />
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <span className="text-sm font-semibold">Frequência</span>
        <Segmented
          label="Frequência"
          options={HABIT_FREQUENCY_OPTIONS}
          value={input.frequency}
          onChange={(f) => set({ frequency: f })}
        />
        {input.frequency === 'WEEKDAYS' && (
          <div className="flex gap-1.5" role="group" aria-label="Dias da semana">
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
                    'h-10 w-10 rounded-full text-sm font-bold',
                    on
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-surface-3 text-muted-foreground',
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
              className="w-20"
              value={timesText}
              onChange={(e) => setTimesText(e.target.value.replace(/\D/g, '').slice(0, 1))}
            />
            <span className="text-sm text-muted-foreground">vezes por semana</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 rounded-card bg-card p-3">
        <span className="min-w-0 flex-1">
          <b className="block text-sm">Lembrete</b>
          <span className="text-xs text-muted-foreground">
            Um aviso no horário, só se ainda não estiver feito.
          </span>
        </span>
        {input.reminderTime && (
          <Input
            type="time"
            step={300}
            aria-label="Hora do lembrete"
            className="w-28"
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
        {mode === 'accept' ? 'Aceitar' : mode === 'edit' ? 'Salvar' : 'Criar hábito'}
      </Button>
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
    </form>
  );
}
