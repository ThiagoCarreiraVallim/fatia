'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ApiError,
  applyHabitLog,
  habitFromLabel,
  habitWeekLabel,
  habitsApi,
  habitsCountLabel,
  nextHabitValue,
  removeHabit,
  replaceHabit,
  type Habit,
  type HabitsToday,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { WEEK_KEY } from '@/components/week/week-screen';

export const HABITS_KEY = ['habits', 'today'] as const;
export const HABIT_LIBRARY_KEY = ['habits', 'library'] as const;

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/** O valor do dia como a lista mostra: "8 de 8 copos", "10 de 10 min". */
function valueLabel(h: Habit): string | null {
  if (h.kind === 'BOOLEAN') return null;
  const unit = h.unit ? ` ${h.unit}` : '';
  return `${h.today.value} de ${h.target ?? 1}${unit}`;
}

/**
 * Marca o dia em um toque, com a lista trocada antes da resposta (o otimista
 * do api-client, comum ao app). Erro desfaz e avisa.
 */
export function useHabitToggle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (h: Habit) => habitsApi.log(h.id, h.today.date, nextHabitValue(h)),
    onMutate: async (h) => {
      await qc.cancelQueries({ queryKey: HABITS_KEY });
      const before = qc.getQueryData<HabitsToday>(HABITS_KEY);
      if (before) qc.setQueryData(HABITS_KEY, applyHabitLog(before, h.id, nextHabitValue(h)));
      return { before };
    },
    onError: (err, _h, ctx) => {
      if (ctx?.before) qc.setQueryData(HABITS_KEY, ctx.before);
      toast(apiMessage(err, 'Não deu para marcar agora.'));
    },
    onSuccess: (habit) => {
      const t = qc.getQueryData<HabitsToday>(HABITS_KEY);
      if (t) qc.setQueryData(HABITS_KEY, replaceHabit(t, habit));
      void qc.invalidateQueries({ queryKey: WEEK_KEY });
    },
  });
}

export function HabitRow({ h, onToggle }: { h: Habit; onToggle: (h: Habit) => void }) {
  const v = valueLabel(h);
  return (
    <li className="flex min-h-[60px] items-center gap-3 rounded-card bg-card px-3 py-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={h.today.done}
        aria-label={`${h.name}: ${h.today.done ? 'feito' : 'marcar como feito'}`}
        onClick={() => onToggle(h)}
        className={cn(
          'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full after:absolute after:-inset-1',
          h.today.done
            ? 'bg-primary text-primary-foreground'
            : 'bg-surface-3 text-muted-foreground',
        )}
      >
        {h.today.done ? <Icon name="check" size={18} /> : <span aria-hidden>{h.emoji ?? ''}</span>}
      </button>
      <Link href={`/habits/${h.id}`} className="min-w-0 flex-1">
        <b className={cn('block truncate text-[15px]', h.today.done && 'text-muted-foreground')}>
          {h.name}
        </b>
        <span className="block truncate text-xs text-muted-foreground">
          {[v ?? h.targetLabel, h.frequencyLabel, habitWeekLabel(h)].filter(Boolean).join(' · ')}
        </span>
      </Link>
      {h.reminder?.enabled && (
        <Icon
          name="bell"
          size={16}
          className="shrink-0 text-muted-foreground"
          aria-label={`Lembrete às ${h.reminder.time}`}
        />
      )}
    </li>
  );
}

/**
 * Hábitos (pranchas Al-S2 e Al-S2d, #390): a lista do dia com a marca em um
 * toque, o "x de y", o sino de quem tem lembrete, os mandados pela equipe
 * esperando resposta, a biblioteca e o criar.
 */
export function HabitsScreen() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: HABITS_KEY, queryFn: habitsApi.today });
  const library = useQuery({ queryKey: HABIT_LIBRARY_KEY, queryFn: habitsApi.library });
  const toggle = useHabitToggle();
  const [declining, setDeclining] = useState<Habit | null>(null);

  const decline = useMutation({
    mutationFn: (h: Habit) => habitsApi.decline(h.id),
    onSuccess: (_r, h) => {
      const t = qc.getQueryData<HabitsToday>(HABITS_KEY);
      if (t) qc.setQueryData(HABITS_KEY, removeHabit(t, h.id));
      setDeclining(null);
      toast('Hábito recusado');
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para recusar agora.')),
  });
  const accept = useMutation({
    mutationFn: (h: Habit) => habitsApi.accept(h.id),
    onSuccess: (habit) => {
      const t = qc.getQueryData<HabitsToday>(HABITS_KEY);
      if (t) qc.setQueryData(HABITS_KEY, replaceHabit(t, habit));
      toast('Hábito aceito');
      void qc.invalidateQueries({ queryKey: WEEK_KEY });
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para aceitar agora.')),
  });

  const t = query.data;

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      {query.isError && (
        <ErrorState
          message="Não deu para carregar os hábitos."
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isLoading && <Skeleton className="h-[320px] rounded-card" />}

      {t && (
        <>
          {t.pending.length > 0 && (
            <section aria-label="Da sua equipe" className="flex flex-col gap-2">
              {t.pending.map((h) => (
                <div key={h.id} className="flex flex-col gap-3 rounded-card bg-card p-4">
                  <span className="self-start rounded-chip bg-brand/15 px-2.5 py-1 text-xs font-semibold text-brand">
                    {habitFromLabel(h)}, você pode ajustar ou recusar
                  </span>
                  <span>
                    <b className="block text-[15px]">
                      {h.emoji ? `${h.emoji} ` : ''}
                      {h.name}
                    </b>
                    <span className="text-xs text-muted-foreground">
                      {[h.targetLabel, h.frequencyLabel].filter(Boolean).join(' · ')}
                      {h.suggestedReminderTime ? ` · lembrete às ${h.suggestedReminderTime}` : ''}
                    </span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button size="xs" disabled={accept.isPending} onClick={() => accept.mutate(h)}>
                      Aceitar
                    </Button>
                    <Button size="xs" variant="secondary" asChild>
                      <Link href={`/habits/${h.id}?accept=1`}>Ajustar</Link>
                    </Button>
                    <Button size="xs" variant="text" onClick={() => setDeclining(h)}>
                      Recusar
                    </Button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {t.items.length === 0 ? (
            <EmptyState
              dsIcon="habit"
              title="Nenhum hábito ainda"
              description="Escolha um da biblioteca ou crie o seu. Um toque por dia marca."
            />
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2 px-1">
                <b className="font-display text-[22px] tabular-nums">{habitsCountLabel(t)}</b>
                <span className="text-[13px] text-muted-foreground">{t.message}</span>
              </div>
              <ul className="flex flex-col gap-2" aria-label="Hábitos de hoje">
                {t.items
                  .filter((h) => h.today.due)
                  .map((h) => (
                    <HabitRow key={h.id} h={h} onToggle={(x) => toggle.mutate(x)} />
                  ))}
              </ul>
              {t.items.some((h) => !h.today.due) && (
                <>
                  <span className="px-1 pt-2 text-xs font-semibold text-muted-foreground">
                    Fora de hoje
                  </span>
                  <ul className="flex flex-col gap-2 opacity-70" aria-label="Fora de hoje">
                    {t.items
                      .filter((h) => !h.today.due)
                      .map((h) => (
                        <HabitRow key={h.id} h={h} onToggle={(x) => toggle.mutate(x)} />
                      ))}
                  </ul>
                </>
              )}
            </>
          )}

          <Button asChild size="lg" full>
            <Link href="/habits/new">
              <Icon name="plus" size={18} />
              Criar hábito
            </Link>
          </Button>

          <section aria-label="Biblioteca de hábitos" className="flex flex-col gap-2 pt-2">
            <span className="px-1 text-[15px] font-bold">Biblioteca de hábitos</span>
            {library.data && (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {library.data.map((l) => (
                  <li key={l.key}>
                    <Link
                      href={`/habits/new?from=${l.key}`}
                      className="flex min-h-[52px] items-center gap-3 rounded-card bg-card px-3 hover:bg-surface-3"
                    >
                      <span aria-hidden className="text-lg">
                        {l.emoji}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {l.name}
                      </span>
                      <Icon name="plus" size={16} className="text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={declining !== null}
        onOpenChange={(o) => !o && setDeclining(null)}
        title="Recusar este hábito?"
        description="Ele sai da sua lista. A equipe vê só que você recusou."
        confirmLabel="Recusar"
        pendingLabel="Recusando..."
        pending={decline.isPending}
        onConfirm={() => declining && decline.mutate(declining)}
      />
    </div>
  );
}
