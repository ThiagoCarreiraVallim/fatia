'use client';

import { surface } from '@fatia/design';
import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  shiftWeek,
  weekActiveLine,
  weekApi,
  shareCardHref,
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
  'relative flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground disabled:opacity-30';

/**
 * "Sua semana" (prancha Al-S1, #390): a semana anda para trás e volta até a
 * de hoje; "6/7" dias ativos comparados com a anterior, os 7 dias, quatro
 * cartões e o card para o Instagram (#392). Só frequência:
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

  return (
    <div className="flex flex-col gap-4 bg-gradient-to-b from-primary/10 to-background to-45% px-4 pb-8 pt-2">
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
            <span className="shrink text-center text-sm tabular-nums text-muted-foreground">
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
                className="flex flex-col items-center gap-1 text-xs font-semibold text-muted-foreground"
              >
                <span aria-hidden>{d.letter}</span>
                <b
                  aria-hidden
                  className={cn(
                    'flex aspect-square w-full max-w-[42px] items-center justify-center rounded-full border text-sm tabular-nums',
                    d.today && w.isCurrent
                      ? 'border-primary bg-primary text-primary-foreground'
                      : d.active
                        ? 'border-primary-text bg-card text-foreground'
                        : d.future
                          ? 'border-border'
                          : 'border-border-strong bg-card text-foreground',
                  )}
                >
                  {d.day}
                </b>
                {d.active && (
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-primary-text" />
                )}
              </li>
            ))}
          </ol>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.625rem),1fr))] gap-3">
            {weekStats(w).map((s, i) => (
              <div
                key={s.key}
                className={`anim-up flex flex-col gap-1 ${surface.card} px-4 py-3.5`}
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

          {/* O card para o Instagram (Al-S6, #392), aberto na semana que está na tela. */}
          <Button size="xl" full asChild>
            <Link href={shareCardHref('week', { date: w.weekStart })}>
              <Icon name="share" size={18} />
              Criar card para o Instagram
            </Link>
          </Button>
        </>
      )}
    </div>
  );
}
