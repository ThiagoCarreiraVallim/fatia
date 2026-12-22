import { usePageLink } from '@/components/layout/page-focus';
import { surface } from '@fatia/design';
import { useState, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/ui/text';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Play, Repeat } from 'lucide-react-native';
import {
  daysAgoLabel,
  feelingOf,
  formatDecimal,
  lastSessionSummary,
  lastWorkoutWhen,
  muscleGroupLabel,
  musclesByRestTone,
  MUSCLE_TONE_LEGEND,
  restedHeadline,
  weeklySetsBars,
  setsCountLabel,
  weeklySetsOverview,
  workoutApi,
  type MuscleTone,
  type WeeklyMuscleSummary,
  type WorkoutSession,
} from '@fatia/api-client';
import { Carousel, LoadingState } from '@/components/ui';
import { MuscleDiagram } from '@/components/workout/muscle-diagram';
import { useStartSession } from '@/components/workout/use-start-session';
import { usePlanPreview } from '@/components/workout/plan-preview-sheet';
import { restToneColors, setsLevelColors } from '@/components/workout/workout-home';
import { colors } from '@/theme/colors';

/**
 * Os cards da aba Treino (prancha `Al-T-Cards-treino`) — réplica de
 * `apps/web/src/components/workout/cards/workout-cards.tsx`, com os textos e
 * as contas de `workout-cards.ts` do api-client.
 */

function Card({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessibilityLabel={label} className={`flex-1 gap-3.5 ${surface.card} p-[18px]`}>
      {children}
    </View>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" className="font-sans-bold text-[13px] text-muted-foreground">
      {children}
    </Text>
  );
}

function CardButton({
  label,
  primary,
  icon: Icon,
  disabled,
  onPress,
}: {
  label: string;
  primary?: boolean;
  icon?: typeof Play;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      {...usePageLink(onPress)}
      className={
        primary
          ? 'min-h-11 grow flex-row items-center justify-center gap-2 rounded-full bg-primary px-3 py-2'
          : 'min-h-11 grow flex-row items-center justify-center gap-2 rounded-full bg-muted px-3 py-2'
      }
      style={{ flexBasis: 116 * fontScale, opacity: disabled ? 0.6 : 1 }}
    >
      {Icon ? (
        <Icon size={16} color={primary ? colors.primaryForeground : colors.foreground} />
      ) : null}
      <Text
        className={
          primary
            ? 'shrink text-center font-sans-bold text-sm text-primary-foreground'
            : 'shrink text-center font-sans-bold text-sm text-foreground'
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** O tom da legenda: o mesmo que o diagrama pinta (`restToneColors`). */
function toneSwatch(tone: MuscleTone): { color: string; opacity: number } {
  if (tone === 'rested') return { color: colors.primary, opacity: 1 };
  if (tone === 'recovering') return { color: colors.steps, opacity: 1 };
  return { color: colors.foreground, opacity: 0.2 };
}

function BodyToneLegend() {
  return (
    <View accessibilityLabel="Legenda" className="gap-1">
      {MUSCLE_TONE_LEGEND.map((item) => {
        const { color, opacity } = toneSwatch(item.tone);
        return (
          <View key={item.tone} className="flex-row items-center gap-1.5">
            <View className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: color, opacity }} />
            <Text className="shrink text-[13px] text-muted-foreground">{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function RestedMusclesCard({ summary }: { summary: WeeklyMuscleSummary }) {
  const router = useRouter();
  const preview = usePlanPreview();
  const plan = summary.suggestedPlan;
  const tones = restToneColors(musclesByRestTone(summary.rested), {
    primary: colors.primary,
    steps: colors.steps,
  });
  const label = summary.rested.length
    ? summary.rested
        .map((r) => `${muscleGroupLabel(r.group)} · ${daysAgoLabel(r.daysSince)}`)
        .join(', ')
    : 'Nenhum grupo descansado';
  return (
    <Card label="Seus músculos hoje">
      <Eyebrow>Seus músculos hoje</Eyebrow>
      <View className="flex-row flex-wrap items-center justify-center gap-3.5">
        <MuscleDiagram primaryMuscles={[]} colors={tones} width={52} accessibilityLabel={label} />
        <View className="min-w-[54%] grow basis-0 gap-2">
          <Text className="font-sans-bold text-base text-foreground">
            {restedHeadline(summary.rested)}
          </Text>
          <BodyToneLegend />
        </View>
      </View>
      <View className="mt-auto flex-row flex-wrap gap-2">
        {plan ? (
          <CardButton
            primary
            icon={Play}
            label={plan.name}
            onPress={() => preview.start(plan.id)}
          />
        ) : null}
        <CardButton label="Outro plano" onPress={() => router.push('/workout/plans')} />
      </View>
    </Card>
  );
}

function RepeatLastCard({ session }: { session: WorkoutSession }) {
  const router = useRouter();
  const start = useStartSession();
  const preview = usePlanPreview();
  const summary = lastSessionSummary(session);
  const feeling = feelingOf(session.feeling);
  const facts = [
    summary.durationMinutes !== null ? `${summary.durationMinutes} min` : null,
    `${summary.sets} ${summary.sets === 1 ? 'série' : 'séries'}`,
    `${formatDecimal(summary.volumeTons)} t`,
    feeling ? `${feeling.emoji} ${feeling.label}` : null,
  ].filter(Boolean);
  return (
    <Card label="Repetir o último treino">
      <Eyebrow>Último treino · {lastWorkoutWhen(session.startedAt)}</Eyebrow>
      <View className="gap-1.5">
        <Text className="font-display text-[22px] leading-[26px] text-foreground">
          {summary.name}
        </Text>
        <Text className="text-[13px] text-muted-foreground">{facts.join(' · ')}</Text>
      </View>
      <View className="mt-auto flex-row flex-wrap gap-2">
        <CardButton
          label="Repetir"
          icon={Repeat}
          disabled={start.isPending}
          // Com plano, a prévia antes (#484); treino livre não tem o que mostrar.
          onPress={() =>
            session.planId
              ? preview.start(session.planId)
              : start.mutate({ planId: session.planId })
          }
        />
        <CardButton primary label="Escolher outro" onPress={() => router.push('/workout/plans')} />
      </View>
    </Card>
  );
}

/**
 * "Séries por músculo" (#476): o corpo pintado pela intensidade da semana e os
 * mais treinados e esquecidos, de relance. Os números de cada grupo ficam a um
 * toque ("Ver números"), no mesmo card, sem drawer: o carrossel não tem onde
 * montar uma folha.
 */
function WeeklySetsByMuscleCard({ summary }: { summary: WeeklyMuscleSummary }) {
  const [numbers, setNumbers] = useState(false);
  const overview = weeklySetsOverview(summary);
  const bars = weeklySetsBars(summary);
  const figureLabel = overview.top.length
    ? `Mais treinados: ${overview.top.map((t) => `${t.label}, ${setsCountLabel(t.sets)}`).join('; ')}. ${overview.forgottenText}.`
    : overview.forgottenText;
  return (
    <Card label="Séries por músculo na semana">
      <View className="flex-row flex-wrap items-center justify-between gap-x-2">
        <Eyebrow>Séries por músculo · semana</Eyebrow>
        <Text className="text-[13px] text-muted-foreground">meta {summary.target}</Text>
      </View>
      {numbers ? (
        <View className="gap-2">
          {bars.map((b) => (
            <View
              key={b.group}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${b.label}: ${b.sets} de ${summary.target} séries`}
              accessibilityValue={{
                min: 0,
                max: summary.target,
                now: Math.min(b.sets, summary.target),
              }}
              className="gap-1"
            >
              <View className="flex-row flex-wrap items-center justify-between gap-x-2">
                <Text className="text-[13px] text-foreground">{b.label}</Text>
                <Text className="text-[13px] text-muted-foreground">{b.sets}</Text>
              </View>
              <View className="h-1.5 overflow-hidden rounded-full bg-muted">
                <View
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${b.ratio * 100}%` }}
                />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View className="flex-row flex-wrap items-center justify-center gap-3.5">
          <MuscleDiagram
            primaryMuscles={[]}
            colors={setsLevelColors(overview.muscleLevels, colors.primary)}
            width={52}
            accessibilityLabel={figureLabel}
          />
          <View className="min-w-[54%] grow basis-0 gap-2">
            {overview.top.map((t, i) => (
              <View
                key={t.group}
                className="flex-row flex-wrap items-baseline justify-between gap-x-2"
              >
                <Text
                  className={
                    i === 0
                      ? 'font-sans-bold text-base text-foreground'
                      : 'font-sans-semibold text-sm text-foreground'
                  }
                >
                  {t.label}
                </Text>
                <Text className="text-[13px] text-muted-foreground">
                  {t.sets} {t.sets === 1 ? 'série' : 'séries'}
                </Text>
              </View>
            ))}
            <Text className="text-[13px] text-muted-foreground">{overview.forgottenText}</Text>
          </View>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={numbers ? 'Ver a figura' : 'Ver os números de cada grupo'}
        onPress={() => setNumbers((v) => !v)}
        className="mt-auto min-h-11 justify-center self-start"
      >
        <Text className="font-sans-bold text-[13px] text-primary-text">
          {numbers ? 'Ver figura' : 'Ver números'}
        </Text>
      </Pressable>
    </Card>
  );
}

type CardKey = 'rested' | 'last' | 'weekly';

/** O carrossel: card sem dado não entra (sem treino nenhum, o "Repetir" não tem o que repetir). */
export function WorkoutCardsCarousel() {
  const { width, fontScale } = useWindowDimensions();
  const itemWidth = Math.round((width - 40) * (fontScale > 1.25 ? 1 : 0.86));
  const muscles = useQuery({
    queryKey: ['workout', 'muscles', 'week'],
    queryFn: () => workoutApi.getWeeklyMuscleSummary(),
  });
  const last = useQuery({
    queryKey: ['workout', 'sessions', 'last'],
    queryFn: () => workoutApi.getLastSession(),
  });

  if (muscles.isLoading || last.isLoading) return <LoadingState />;

  const keys: CardKey[] = [
    ...(muscles.data ? (['rested'] as const) : []),
    ...(last.data ? (['last'] as const) : []),
    ...(muscles.data ? (['weekly'] as const) : []),
  ];
  if (keys.length === 0) return null;

  return (
    <Carousel
      bleed={20}
      data={keys}
      keyExtractor={(k) => k}
      itemWidth={itemWidth}
      renderItem={({ item }) => (
        <View style={{ width: itemWidth }} className="min-h-[220px]">
          {item === 'rested' && muscles.data ? <RestedMusclesCard summary={muscles.data} /> : null}
          {item === 'last' && last.data ? <RepeatLastCard session={last.data} /> : null}
          {item === 'weekly' && muscles.data ? (
            <WeeklySetsByMuscleCard summary={muscles.data} />
          ) : null}
        </View>
      )}
    />
  );
}
