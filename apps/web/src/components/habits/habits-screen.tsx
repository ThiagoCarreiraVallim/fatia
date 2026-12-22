'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ApiError,
  applyHabitLog,
  habitFromLabel,
  habitKindChip,
  habitStreakLabel,
  habitSubline,
  habitsApi,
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
import { TopBarActions } from '@/components/layout/app-top-bar';
import { headerButtonClass } from '@/components/layout/tab-header';

export const HABITS_KEY = ['habits', 'today'] as const;
export const HABIT_LIBRARY_KEY = ['habits', 'library'] as const;

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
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

export function HabitRow({
  h,
  onToggle,
  compact = false,
}: {
  h: Habit;
  onToggle: (h: Habit) => void;
  compact?: boolean;
}) {
  const streak = habitStreakLabel(h);
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-card px-4 py-3.5 transition-colors duration-300',
        h.today.done ? 'bg-primary/15' : 'bg-card',
        compact && 'px-3 py-2',
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={h.today.done}
        aria-label={`${h.name}: ${h.today.done ? 'feito' : 'marcar como feito'}`}
        onClick={() => onToggle(h)}
        className={cn(
          'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px] after:absolute after:-inset-1.5',
          h.today.done
            ? 'bg-primary text-primary-foreground'
            : 'shadow-[inset_0_0_0_2px_hsl(var(--border-strong))]',
        )}
      >
        {h.today.done && <Icon name="check" size={16} className="anim-pop" />}
      </button>
      <Link href={`/habits/${h.id}`} className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <b className="truncate text-[15px]">{h.name}</b>
        <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="rounded-md bg-surface-3 px-[7px] py-0.5 text-[11px] font-bold text-muted-foreground">
            {habitKindChip(h)}
          </span>
          <span className="tabular-nums">{habitSubline(h)}</span>
          {h.reminder?.enabled && (
            <span
              className="flex items-center gap-[3px]"
              aria-label={`Lembrete às ${h.reminder.time}`}
            >
              <Icon name="bell" size={12} />
              <span aria-hidden className="tabular-nums">
                {h.reminder.time}
              </span>
            </span>
          )}
        </span>
      </Link>
      {streak && (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{streak}</span>
      )}
    </li>
  );
}

/** O anel do "3 de 5": a parte feita em verde. */
function ProgressRing({ done, due }: { done: number; due: number }) {
  const pct = due === 0 ? 0 : Math.min(100, Math.round((done / due) * 100));
  return (
    <span className="relative flex h-16 w-16 items-center justify-center" aria-hidden>
      <svg width="64" height="64" viewBox="0 0 36 36" className="-rotate-90">
        <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="stroke-surface-3" />
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={100 - pct}
          className="stroke-primary transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      {due > 0 && done >= due && (
        <Icon name="check" size={20} className="anim-pop absolute text-primary" />
      )}
    </span>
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
      <TopBarActions>
        <Link href="/habits/new" aria-label="Novo hábito" className={headerButtonClass('lime')}>
          <Icon name="plus" size={20} />
        </Link>
      </TopBarActions>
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
                  <span className="self-start rounded-chip bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
                    {habitFromLabel(h)} · você pode ajustar ou recusar
                  </span>
                  <span>
                    <b className="block text-[15px]">{h.name}</b>
                    <span className="text-xs text-muted-foreground">
                      {[h.targetLabel, h.frequencyLabel].filter(Boolean).join(' · ')}
                      {h.suggestedReminderTime ? ` · lembrete às ${h.suggestedReminderTime}` : ''}
                    </span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="xs"
                      className="min-h-11 px-3"
                      disabled={accept.isPending}
                      onClick={() => accept.mutate(h)}
                    >
                      Aceitar
                    </Button>
                    <Button size="xs" className="min-h-11 px-3" variant="secondary" asChild>
                      <Link href={`/habits/${h.id}?accept=1`}>Ajustar</Link>
                    </Button>
                    <Button
                      size="xs"
                      className="min-h-11 px-3"
                      variant="text"
                      onClick={() => setDeclining(h)}
                    >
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
              <div className="flex items-center justify-between gap-2">
                <span className="flex flex-col gap-1">
                  <b className="font-display text-[44px] leading-none tabular-nums">
                    {t.done}
                    <span className="ml-1 text-[22px] text-muted-foreground">de {t.due}</span>
                  </b>
                  <span className="text-[13px] text-muted-foreground">
                    {t.due > 0 && t.done >= t.due ? 'dia completo!' : 'hoje'}
                  </span>
                </span>
                <ProgressRing done={t.done} due={t.due} />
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

          <Link
            href="/habits/new"
            className="inline-flex min-h-11 items-center text-[15px] font-bold text-primary-text"
          >
            Biblioteca de hábitos
          </Link>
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
