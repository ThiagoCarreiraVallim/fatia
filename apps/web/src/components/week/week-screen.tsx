'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  shiftWeek,
  weekActiveLine,
  weekApi,
  weekCardAction,
  weekRangeLabel,
  weekStats,
  weekStrip,
  weekToday,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Debaixo de `dashboard`: o que invalida o Hoje (água, treino, hábito) refaz a semana. */
export const WEEK_KEY = ['dashboard', 'week'] as const;

const navButton =
  'relative flex h-9 w-9 items-center justify-center rounded-full bg-card text-foreground after:absolute after:-inset-1 disabled:opacity-30';

/**
 * "Sua semana" (prancha Al-S1, #390): a semana anda para trás e volta até a
 * de hoje; "6/7" dias ativos comparados com a anterior, os 7 dias, quatro
 * cartões e o card para o Instagram (desligado até a #392). Só frequência:
 * nunca peso nem o que a pessoa comeu.
 */
export function WeekScreen() {
  const [date, setDate] = useState<string | undefined>(undefined);
  const query = useQuery({
    queryKey: [...WEEK_KEY, date ?? 'today'],
    queryFn: () => weekApi.get(date),
    placeholderData: keepPreviousData,
  });
  const w = query.data;
  const card = weekCardAction();

  return (
    <div className="flex flex-col gap-4 bg-[linear-gradient(180deg,#152313_0%,hsl(var(--background))_45%)] px-4 pb-8 pt-2">
      {query.isError && (
        <ErrorState
          message="Não deu para carregar a semana."
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isLoading && <Skeleton className="h-[520px] rounded-card" />}

      {w && (
        <>
          <div className="flex items-center justify-center gap-1">
            <button
              type="button"
              aria-label="Semana anterior"
              className={navButton}
              onClick={() => setDate(shiftWeek(w.weekStart, -1))}
            >
              <Icon name="chevL" size={16} />
            </button>
            <span className="min-w-[128px] text-center text-sm tabular-nums text-muted-foreground">
              {weekRangeLabel(w.weekStart, w.weekEnd)}
            </span>
            <button
              type="button"
              aria-label="Próxima semana"
              className={navButton}
              disabled={w.isCurrent}
              onClick={() => setDate(shiftWeek(w.weekStart, 1))}
            >
              <Icon name="chevR" size={16} />
            </button>
          </div>

          <section aria-label="Resumo" className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-[0.08em] text-primary-text">
              Sua semana
            </span>
            <span
              key={w.weekStart}
              className="anim-pop font-display text-[96px] font-bold leading-[0.9] tracking-[-0.05em] tabular-nums"
            >
              {w.activeDays}
              <span className="text-[40px] text-muted-foreground">/{w.totalDays}</span>
            </span>
            <span className="text-[17px] font-bold">{weekActiveLine(w)}</span>
            <span className="text-[13px] text-muted-foreground">{w.summary}</span>
          </section>

          <ol className="grid grid-cols-7 gap-1.5" aria-label="Dias da semana">
            {weekStrip(w, weekToday(w)).map((d) => (
              <li
                key={d.date}
                aria-label={`${d.letter} ${d.day}: ${d.future ? 'ainda não chegou' : d.active ? 'dia ativo' : 'sem registro'}`}
                className={cn(
                  'flex h-[62px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold',
                  d.today && w.isCurrent
                    ? 'bg-primary text-primary-foreground'
                    : d.active
                      ? 'bg-card text-muted-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary)/0.45)]'
                      : 'bg-card text-muted-foreground',
                  d.future && 'opacity-50',
                )}
              >
                <span aria-hidden>{d.letter}</span>
                <b
                  aria-hidden
                  className={cn(
                    'text-[15px] tabular-nums',
                    d.today && w.isCurrent ? 'text-primary-foreground' : 'text-foreground',
                  )}
                >
                  {d.day}
                </b>
              </li>
            ))}
          </ol>

          <div className="grid grid-cols-2 gap-3">
            {weekStats(w).map((s, i) => (
              <div
                key={s.key}
                className="anim-up flex flex-col gap-1 rounded-card bg-card px-4 py-3.5"
                style={{ animationDelay: `${(i + 2) * 40}ms` }}
              >
                <b className="font-display text-[26px] leading-tight tabular-nums">{s.value}</b>
                <span className="text-[13px] text-muted-foreground">{s.label}</span>
                {s.delta && (
                  <span className="mt-1 rounded-chip bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary-text">
                    {s.delta}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* O card para o Instagram (Al-S6) é da #392: até lá o botão fica desligado. */}
          <Button size="xl" full disabled={card.disabled} aria-describedby="week-card-caption">
            <Icon name="share" size={18} />
            {card.label}
          </Button>
          {card.caption && (
            <span
              id="week-card-caption"
              className="-mt-2 text-center text-xs text-muted-foreground"
            >
              {card.caption}
            </span>
          )}
        </>
      )}
    </div>
  );
}
