'use client';

import { surface } from '@fatia/design';

import Link from 'next/link';
import { Play, Repeat } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  daysAgoLabel,
  feelingOf,
  formatDecimal,
  lastSessionSummary,
  muscleGroupLabel,
  MUSCLE_TONE_LEGEND,
  musclesByRestTone,
  type MuscleTone,
  type RestedMuscle,
  lastWorkoutWhen,
  restedHeadline,
  weeklySetsBars,
  setsCountLabel,
  weeklySetsOverview,
  type SetsLevel,
  workoutApi,
  type WeeklyMuscleSummary,
  type WorkoutSession,
} from '@fatia/api-client';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { Skeleton } from '@/components/ui/skeleton';
import { MuscleDiagram } from '../muscle-diagram';
import { PlanPreviewSheet } from '../plan-preview-sheet';
import { useStartSession } from '../use-start-session';
import { cn } from '@/lib/utils';

/** A cor de cada tom do descanso, em token (o diagrama resolve a variável). */
const TONE_FILL: Record<MuscleTone, string> = {
  rested: 'hsl(var(--primary))',
  recovering: 'hsl(var(--steps))',
  recent: 'hsl(var(--foreground) / 0.18)',
};

/**
 * "Seus músculos hoje" (#377): o diagrama anatômico completo, cada músculo no
 * tom do descanso do grupo. Nunca a silhueta simplificada da prancha.
 */
export function RestedBody({ rested }: { rested: readonly RestedMuscle[] }) {
  const colors = useMemo(() => {
    const tones = musclesByRestTone(rested);
    return Object.fromEntries(Object.entries(tones).map(([m, t]) => [m, TONE_FILL[t]]));
  }, [rested]);
  const label = rested.length
    ? rested.map((r) => `${muscleGroupLabel(r.group)} · ${daysAgoLabel(r.daysSince)}`).join(', ')
    : 'Nenhum grupo descansado';
  return <MuscleDiagram colors={colors} label={label} view="both" sizeClassName="w-14" />;
}

export function BodyToneLegend() {
  return (
    <ul aria-label="Legenda" className="flex flex-col gap-1">
      {MUSCLE_TONE_LEGEND.map((item) => (
        <li key={item.tone} className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <span
            aria-hidden
            className="h-2 w-2 shrink-0 rounded-[2px]"
            style={{ background: TONE_FILL[item.tone] }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

const card = `flex h-full flex-col gap-3.5 ${surface.card} p-[18px]`;
const eyebrow = 'text-[13px] font-bold text-muted-foreground';
const primaryBtn =
  'anim-press flex min-h-11 min-w-0 grow basis-[7.25rem] items-center justify-center gap-2 rounded-full bg-primary px-3 py-2 text-center text-sm font-extrabold text-primary-foreground disabled:opacity-60';
const secondaryBtn =
  'anim-press flex min-h-11 min-w-0 grow basis-[7.25rem] items-center justify-center gap-2 rounded-full bg-muted px-3 py-2 text-center text-sm font-extrabold text-foreground';

/** 1 · Músculos descansados: sugere o plano da pessoa que os trabalha, sem obrigar. */
export function RestedMusclesCard({ summary }: { summary: WeeklyMuscleSummary }) {
  const [preview, setPreview] = useState<string | null>(null);
  const plan = summary.suggestedPlan;
  return (
    <section aria-label="Seus músculos hoje" className={card}>
      <h3 className={eyebrow}>Seus músculos hoje</h3>
      <div className="flex flex-wrap items-center justify-center gap-3.5">
        <div className="shrink-0">
          <RestedBody rested={summary.rested} />
        </div>
        <div className="flex min-w-[54%] flex-1 flex-col gap-2">
          <p className="text-base font-bold leading-snug text-foreground">
            {restedHeadline(summary.rested)}
          </p>
          <BodyToneLegend />
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        {plan ? (
          <button type="button" onClick={() => setPreview(plan.id)} className={primaryBtn}>
            <Play size={16} aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]">{plan.name}</span>
          </button>
        ) : null}
        <Link href="/workout/plans" className={secondaryBtn}>
          Outro plano
        </Link>
      </div>
      <PlanPreviewSheet planId={preview} onOpenChange={(open) => !open && setPreview(null)} />
    </section>
  );
}

/** 2 · Repetir o último: para quem faz sempre o mesmo treino, com a sensação marcada no fim. */
export function RepeatLastCard({ session }: { session: WorkoutSession }) {
  const start = useStartSession();
  const [preview, setPreview] = useState<string | null>(null);
  const summary = lastSessionSummary(session);
  const feeling = feelingOf(session.feeling);
  const facts = [
    summary.durationMinutes !== null ? `${summary.durationMinutes} min` : null,
    `${summary.sets} ${summary.sets === 1 ? 'série' : 'séries'}`,
    `${formatDecimal(summary.volumeTons)} t`,
  ].filter(Boolean);
  return (
    <section aria-label="Repetir o último treino" className={card}>
      <h3 className={eyebrow}>Último treino · {lastWorkoutWhen(session.startedAt)}</h3>
      <div className="flex flex-col gap-1.5">
        <p className="line-clamp-2 font-display text-[22px] font-bold leading-[26px] text-foreground">
          {summary.name}
        </p>
        <p className="text-[13px] tabular-nums text-muted-foreground">{facts.join(' · ')}</p>
        {feeling ? (
          <p className="flex items-center gap-1.5 text-sm text-foreground">
            <span aria-hidden className="text-lg">
              {feeling.emoji}
            </span>
            <span>{feeling.label}</span>
          </p>
        ) : null}
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <button
          type="button"
          disabled={start.isPending}
          // Com plano, mostra o treino antes (#542); a sessão avulsa começa direto.
          onClick={() =>
            session.planId ? setPreview(session.planId) : start.mutate(session.planId)
          }
          className={secondaryBtn}
        >
          <Repeat size={16} aria-hidden />
          Repetir
        </button>
        <Link href="/workout/plans" className={primaryBtn}>
          Escolher outro
        </Link>
      </div>
      <PlanPreviewSheet planId={preview} onOpenChange={(open) => !open && setPreview(null)} />
    </section>
  );
}

/** A intensidade da semana na figura: 35%, 65% e a cor cheia do primário. */
const SETS_LEVEL_FILL: Record<SetsLevel, string> = {
  1: 'hsl(var(--primary) / 0.35)',
  2: 'hsl(var(--primary) / 0.65)',
  3: 'hsl(var(--primary))',
};

/**
 * 3 · Séries por músculo na semana (#542, o #476 do app): o corpo pintado pela
 * intensidade da semana e os mais treinados e esquecidos, de relance. Os
 * números de cada grupo contra a meta ficam a um toque ("Ver números").
 */
export function WeeklySetsByMuscleCard({ summary }: { summary: WeeklyMuscleSummary }) {
  const [numbers, setNumbers] = useState(false);
  const overview = weeklySetsOverview(summary);
  const colors = Object.fromEntries(
    Object.entries(overview.muscleLevels).map(([m, level]) => [m, SETS_LEVEL_FILL[level]]),
  );
  const bars = weeklySetsBars(summary);
  const figureLabel = overview.top.length
    ? `Mais treinados: ${overview.top.map((t) => `${t.label}, ${setsCountLabel(t.sets)}`).join('; ')}. ${overview.forgottenText}.`
    : overview.forgottenText;
  return (
    <section aria-label="Séries por músculo na semana" className={card}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className={eyebrow}>Séries por músculo · semana</h3>
        <span className="text-[13px] text-muted-foreground">meta {summary.target}</span>
      </div>
      {numbers ? (
        <ul className="flex flex-col gap-2">
          {bars.map((b, i) => (
            <li key={b.group} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2 text-[13px]">
                <span className="text-foreground">{b.label}</span>
                <span className="tabular-nums text-muted-foreground">{b.sets}</span>
              </div>
              <div
                role="meter"
                aria-label={`${b.label}: ${b.sets} de ${summary.target} séries`}
                aria-valuemin={0}
                aria-valuemax={summary.target}
                aria-valuenow={Math.min(b.sets, summary.target)}
                className="h-1.5 rounded-full bg-surface-3"
              >
                <span
                  style={{ width: `${b.ratio * 100}%`, ['--i' as string]: i }}
                  className={cn('anim-grow-x block h-full rounded-full bg-primary')}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-3.5">
          <div className="shrink-0">
            <MuscleDiagram
              primaryMuscles={[]}
              colors={colors}
              label={figureLabel}
              view="both"
              sizeClassName="w-14"
            />
          </div>
          <div className="flex min-w-[54%] flex-1 flex-col gap-2">
            {overview.top.map((t, i) => (
              <p key={t.group} className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span
                  className={cn(
                    'min-w-0 [overflow-wrap:anywhere] text-foreground',
                    i === 0 ? 'text-base font-bold' : 'text-sm font-semibold',
                  )}
                >
                  {t.label}
                </span>
                <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                  {t.sets} {t.sets === 1 ? 'série' : 'séries'}
                </span>
              </p>
            ))}
            <p className="text-[13px] text-muted-foreground">{overview.forgottenText}</p>
          </div>
        </div>
      )}
      <button
        type="button"
        aria-label={numbers ? 'Ver a figura' : 'Ver os números de cada grupo'}
        onClick={() => setNumbers((v) => !v)}
        className="mt-auto flex min-h-11 items-center self-start text-[13px] font-bold text-primary-text"
      >
        {numbers ? 'Ver figura' : 'Ver números'}
      </button>
    </section>
  );
}

/**
 * O carrossel da aba Treino (prancha `Al-T-Cards-treino`): músculos
 * descansados, repetir o último e séries por músculo. Card sem dado não entra
 * (sem treino nenhum, o "Repetir" não tem o que repetir).
 */
export function WorkoutCardsCarousel() {
  const muscles = useQuery({
    queryKey: ['workout', 'muscles', 'week'],
    queryFn: () => workoutApi.getWeeklyMuscleSummary(),
  });
  const last = useQuery({
    queryKey: ['workout', 'sessions', 'last'],
    queryFn: () => workoutApi.getLastSession(),
  });

  if (muscles.isLoading || last.isLoading) {
    return <Skeleton className="h-56 rounded-3xl bg-muted" />;
  }

  const items = [
    muscles.data ? <RestedMusclesCard key="rested" summary={muscles.data} /> : null,
    last.data ? <RepeatLastCard key="last" session={last.data} /> : null,
    muscles.data ? <WeeklySetsByMuscleCard key="weekly" summary={muscles.data} /> : null,
  ].filter(Boolean);
  if (items.length === 0) return null;

  return (
    <Carousel navigation opts={{ align: 'start' }} bleed={20} aria-label="Cards de treino">
      <CarouselContent>
        {items.map((item, i) => (
          <CarouselItem key={i} className="basis-[86%] sm:basis-1/2">
            {item}
          </CarouselItem>
        ))}
      </CarouselContent>
    </Carousel>
  );
}
