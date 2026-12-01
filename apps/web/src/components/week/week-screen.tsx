'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { IconName } from '@fatia/design';
import {
  activeDaysLabel,
  previousWeekLine,
  weekApi,
  weekCardAction,
  weekRangeLabel,
  weekStrip,
  weekThemes,
  weekToday,
  type WeekTheme,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Debaixo de `dashboard`: o que invalida o Hoje (água, treino, hábito) refaz a semana. */
export const WEEK_KEY = ['dashboard', 'week'] as const;

const THEME: Record<WeekTheme, { icon: IconName; dot: string; text: string }> = {
  workout: { icon: 'dumbbell', dot: 'bg-primary', text: 'text-primary' },
  meal: { icon: 'apple', dot: 'bg-protein', text: 'text-protein' },
  water: { icon: 'drop', dot: 'bg-water', text: 'text-water' },
  steps: { icon: 'steps', dot: 'bg-steps', text: 'text-steps' },
  habit: { icon: 'habit', dot: 'bg-brand', text: 'text-brand' },
  visit: { icon: 'pin', dot: 'bg-foreground', text: 'text-muted-foreground' },
};

/**
 * "Sua semana" (prancha Al-S1, #390): dias ativos, a frase-resumo comparada
 * com a semana anterior, os 7 dias e as linhas por tema. Só frequência: nunca
 * peso, kcal ou o que a pessoa comeu.
 */
export function WeekScreen() {
  const query = useQuery({ queryKey: WEEK_KEY, queryFn: weekApi.get });
  const w = query.data;
  // O card para o Instagram (Al-S6) é da #392: até lá o botão fica desligado.
  const card = weekCardAction();

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      {query.isError && (
        <ErrorState
          message="Não deu para carregar a semana."
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isLoading && <Skeleton className="h-[460px] rounded-card" />}

      {w && (
        <>
          <section className="flex flex-col gap-3 rounded-card bg-card p-4" aria-label="Resumo">
            <span className="text-[13px] text-muted-foreground">
              {weekRangeLabel(w.weekStart, w.weekEnd)}
            </span>
            <b className="font-display text-[28px] leading-none tabular-nums">
              {activeDaysLabel(w)}
            </b>
            <p className="text-[15px] leading-snug">{w.summary}</p>
            <span className="text-[13px] text-muted-foreground">{previousWeekLine(w)}</span>
            <ol className="grid grid-cols-7 gap-1.5" aria-label="Dias da semana">
              {weekStrip(w, weekToday(w)).map((d) => (
                <li
                  key={d.date}
                  aria-label={`${d.letter} ${d.day}: ${d.future ? 'ainda não chegou' : d.active ? 'dia ativo' : 'sem registro'}`}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={cn(
                      'text-[11px] font-semibold',
                      d.today ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {d.letter}
                  </span>
                  <span
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-bold tabular-nums',
                      d.active
                        ? 'bg-primary text-primary-foreground'
                        : d.future
                          ? 'border border-dashed border-subtle text-muted-foreground'
                          : 'bg-surface-3 text-muted-foreground',
                      d.today && !d.active && 'ring-2 ring-primary',
                    )}
                  >
                    {d.day}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="flex flex-col gap-3 rounded-card bg-card p-4" aria-label="Por tema">
            <span className="text-[15px] font-bold">Por tema</span>
            {weekThemes(w).map((t) => {
              const v = THEME[t.key];
              return (
                <div key={t.key} className="flex items-center gap-3">
                  <Icon name={v.icon} size={18} className={cn('shrink-0', v.text)} />
                  <span className="min-w-0 flex-1">
                    <b className="block text-sm">{t.label}</b>
                    <span className="block text-xs text-muted-foreground">{t.detail}</span>
                  </span>
                  <span className="flex shrink-0 gap-1" aria-label={`${t.days} de 7 dias`}>
                    {t.marks.map((m, i) => (
                      <i
                        key={i}
                        aria-hidden
                        className={cn(
                          'h-2 w-2 rounded-full',
                          m === null
                            ? 'bg-transparent ring-1 ring-subtle'
                            : m
                              ? v.dot
                              : 'bg-surface-3',
                        )}
                      />
                    ))}
                  </span>
                </div>
              );
            })}
          </section>

          <div className="flex gap-2">
            <Button asChild variant="secondary" className="flex-1">
              <Link href="/habits">Hábitos</Link>
            </Button>
            <Button asChild variant="secondary" className="flex-1">
              <Link href="/progress/consistency">Constância</Link>
            </Button>
          </div>

          <Button size="xl" full disabled={card.disabled} aria-describedby="week-card-caption">
            <Icon name="share" size={18} />
            {card.label}
          </Button>
          {card.caption && (
            <span id="week-card-caption" className="text-center text-xs text-muted-foreground">
              {card.caption}
            </span>
          )}
        </>
      )}
    </div>
  );
}
