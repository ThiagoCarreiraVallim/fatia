import { PageLink } from '@/components/layout/page-focus';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  OVERVIEW_RANGES,
  chartDestination,
  overviewRange,
  type ChartKind,
  achievementTally,
  assessmentKeys,
  assessmentsApi,
  averagePace,
  bucketize,
  formatDecimal,
  formatInteger,
  formatMeasure,
  formatPace,
  progressApi,
  signedDelta,
  signedPercent,
  strengthRecordCount,
  strengthTrend,
  workoutApi,
} from '@fatia/api-client';
import { surface, type IconName } from '@fatia/design';
import { Screen } from '@/components/layout/screen';
import { Segmented } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { MiniBars, Sparkline, ToneBadge, heatColor } from '@/components/progress/progress-ui';
import { colors } from '@/theme/colors';

/**
 * Progresso (prancha Al-G1, #382) — réplica de
 * `apps/web/src/components/progress/progress-screen.tsx`.
 */
export default function ProgressScreen() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 360 || fontScale > 1.25;
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ days?: string }>();
  const range = overviewRange(params.days);
  const [refreshing, setRefreshing] = useState(false);
  const days = Number(range);

  const assessments = useQuery({
    queryKey: assessmentKeys.list(),
    queryFn: () => assessmentsApi.list(),
  });
  const requests = useQuery({
    queryKey: assessmentKeys.requests(),
    queryFn: () => assessmentsApi.requests(),
  });
  const fat =
    assessments.data?.assessments.find((a) => a.bodyFatPercent !== null)?.bodyFatPercent ?? null;
  const weight = useQuery({
    queryKey: ['progress', 'weight', days],
    queryFn: () => progressApi.weight(days),
  });
  const steps = useQuery({
    queryKey: ['progress', 'steps', days],
    queryFn: () => progressApi.steps(days),
  });
  const volume = useQuery({
    queryKey: ['progress', 'volume', days],
    queryFn: () => progressApi.volume(days),
  });
  const cardio = useQuery({
    queryKey: ['progress', 'cardio', 'all', days, 'pace'],
    queryFn: () => progressApi.cardio(null, days, 'pace'),
  });
  const consistency = useQuery({
    queryKey: ['progress', 'consistency', 'month'],
    queryFn: () => progressApi.consistency('month'),
  });
  const records = useQuery({
    queryKey: ['workout', 'records', 'overview'],
    queryFn: () => workoutApi.recordsOverview(),
  });
  const achievements = useQuery({
    queryKey: ['achievements', 'list'],
    // O GET só lê; a reavaliação (POST, idempotente) grava o que já vale, como no Hoje.
    queryFn: async () => {
      await progressApi.refreshAchievements();
      return progressApi.listAchievements();
    },
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['progress'] }),
      qc.invalidateQueries({ queryKey: ['workout', 'records', 'overview'] }),
      qc.invalidateQueries({ queryKey: ['achievements', 'list'] }),
      qc.invalidateQueries({ queryKey: assessmentKeys.all }),
    ]);
    setRefreshing(false);
  };

  const w = weight.data;
  const weightValues = w?.points.map((p) => p.weightKg) ?? [];
  const current = w?.currentWeightKg ?? null;
  const stepValues = steps.data?.points.map((p) => p.steps) ?? [];
  // Volume por treino: a semana de hoje, pela metade, não vira queda.
  const strength = strengthTrend(volume.data?.weeks ?? []);
  const pace = cardio.data ? averagePace(cardio.data) : null;
  const paceValues = (cardio.data?.points ?? [])
    .map((p) => p.paceSecondsPerKm)
    .filter((v): v is number => v !== null)
    // Ritmo menor é melhor: invertido, a linha sobe quando melhora.
    .map((v) => -v);

  const report = consistency.data;
  const last14 = report?.days.slice(-14) ?? [];
  const tally = achievements.data ? achievementTally(achievements.data) : null;
  const recordCount = records.data ? strengthRecordCount(records.data) : null;

  const minis: {
    kind: ChartKind;
    label: string;
    icon: IconName;
    color: string;
    value: string;
    unit: string;
    chart: ReactNode;
  }[] = [
    {
      kind: 'steps',
      label: 'Passos',
      icon: 'steps',
      color: colors.steps,
      value: steps.data && stepValues.length ? formatInteger(steps.data.averageDaily) : '—',
      unit: '',
      chart: <MiniBars values={bucketize(stepValues, 7)} height={22} />,
    },
    {
      kind: 'strength',
      label: 'Força',
      icon: 'dumbbell',
      color: colors.primary,
      value: strength.percent === null ? '—' : signedPercent(strength.percent),
      unit: '',
      chart: <Sparkline values={strength.values} height={22} fill={false} />,
    },
    {
      kind: 'cardio',
      label: 'Cardio',
      icon: 'heart',
      color: colors.danger,
      value: formatPace(pace),
      unit: pace === null ? '' : ' /km',
      chart: <Sparkline values={paceValues} height={22} fill={false} color={colors.danger} />,
    },
  ];

  const go = (href: string) => router.push(href as never);

  return (
    <Screen onRefresh={() => void onRefresh()} refreshing={refreshing}>
      <View className="gap-3 px-4 pb-8 pt-2">
        <Segmented
          label="Período"
          options={OVERVIEW_RANGES.map((r) => ({ value: String(r.value), label: r.label }))}
          value={range}
          onChange={(next) => router.setParams({ days: next })}
        />
        <View className={`gap-3 ${surface.card} p-4`}>
          <PageLink
            accessibilityLabel={`Peso: ${current === null ? 'sem registro' : `${formatDecimal(current)} kg`}. Ver gráfico`}
            onPress={() => go(chartDestination('weight', range))}
            className="gap-1"
          >
            <View className="flex-row flex-wrap items-center justify-between">
              <Text className="text-[15px] text-muted-foreground">Peso</Text>
              {w && weightValues.length >= 2 ? (
                <ToneBadge tone="mute" label={signedDelta(w.totalDeltaKg, 'kg')} />
              ) : null}
            </View>
            <View className="flex-row items-baseline">
              <Text className="font-display text-[40px] leading-[44px] text-foreground">
                {current === null ? '—' : formatDecimal(current)}
              </Text>
              <Text className="ml-1 font-sans-semibold text-base text-muted-foreground">kg</Text>
            </View>
            {weightValues.length >= 2 ? <Sparkline values={weightValues} height={96} /> : null}
          </PageLink>

          <View className={stack ? 'gap-2' : 'flex-row gap-2'}>
            {minis.map((m) => (
              <PageLink
                key={m.label}
                style={stack ? undefined : { flexBasis: 0 }}

                accessibilityLabel={`${m.label}: ${m.value}${m.unit}`}
                onPress={() => go(chartDestination(m.kind, range))}
                className={`grow shrink gap-0.5 ${surface.icon} px-2.5 pb-2 pt-2.5`}
              >
                <View className="flex-row items-center gap-1">
                  <Icon name={m.icon} size={16} color={m.color} />
                  <Text className="text-[12px] text-muted-foreground">{m.label}</Text>
                </View>
                <Text className="font-sans-bold text-base text-foreground">
                  {m.value}
                  <Text className="font-sans-semibold text-[11px] text-muted-foreground">
                    {m.unit}
                  </Text>
                </Text>
                {m.chart}
              </PageLink>
            ))}
          </View>

          <PageLink
            onPress={() => go(chartDestination('weight', range))}
            className="min-h-11 flex-row items-center justify-between border-t border-border pt-3"
          >
            <Text className="shrink font-sans-bold text-sm text-foreground">
              Ver todos os gráficos
            </Text>
            <Icon name="chevR" size={16} color={colors.faintForeground} />
          </PageLink>
        </View>

        <PageLink
          accessibilityLabel={
            report
              ? `Constância: ${report.streak.periodos} dias seguidos, ${report.activeDays} de ${report.totalDays} dias ativos`
              : 'Constância'
          }
          onPress={() => go('/progress/consistency')}
          className={`gap-3 ${surface.card} p-4`}
        >
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text className="flex-1 text-[15px] text-muted-foreground">
              Constância
              {report ? (
                <Text className="text-warning">
                  {' '}
                  · {report.streak.periodos}{' '}
                  {report.streak.periodos === 1 ? 'dia seguido' : 'dias seguidos'}
                </Text>
              ) : null}
            </Text>
            <View className="flex-row items-center gap-1">
              <Text className="font-sans-bold text-sm text-foreground">
                {report ? `${report.activeDays}/${report.totalDays} dias` : '—'}
              </Text>
              <Icon name="chevR" size={16} color={colors.faintForeground} />
            </View>
          </View>
          <View className="flex-row gap-1">
            {last14.map((d) => (
              <View
                key={d.date}
                style={[{ flex: 1, aspectRatio: 1, borderRadius: 5 }, heatColor(d.count)]}
              />
            ))}
          </View>
        </PageLink>

        <View className={stack ? 'gap-2' : 'flex-row gap-2'}>
          {/* % de gordura da avaliação mais recente (Al-G2, #383); no canto, os pedidos em aberto. */}
          <SmallCard
            stack={stack}
            onPress={() => go('/progress/assessments')}
            icon="ruler"
            color={colors.steps}
            value={fat === null ? '—' : `${formatMeasure(fat)}%`}
            label="gordura"
            badge={requests.data?.length || null}
          />
          <SmallCard
            stack={stack}
            onPress={() => go('/progress/records')}
            icon="trophy"
            color={colors.steps}
            value={recordCount === null ? '—' : String(recordCount)}
            label="recordes"
          />
          <SmallCard
            stack={stack}
            onPress={() => go('/progress/achievements')}
            icon="medal"
            color={colors.primaryText}
            value={tally ? `${tally.got}/${tally.total}` : '—'}
            label="conquistas"
          />
        </View>
      </View>
    </Screen>
  );
}

function SmallCard({
  stack,
  onPress,
  icon,
  color,
  value,
  label,
  badge = null,
}: {
  stack: boolean;
  onPress: () => void;
  icon: IconName;
  color: string;
  value: string;
  label: string;
  /** Pedidos em aberto (Al-G1: o "1" no canto da gordura). */
  badge?: number | null;
}) {
  const body = (
    <>
      <View className="flex-row items-start justify-between">
        <Icon name={icon} color={color} />
        {badge ? (
          <View
            accessibilityLabel={`${badge} ${badge === 1 ? 'avaliação pedida' : 'avaliações pedidas'}`}
            className="h-6 min-w-6 items-center justify-center rounded-full bg-warning/20 px-1.5"
          >
            <Text className="font-sans-bold text-[12px] text-warning">{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text className="font-display text-[22px] leading-[28px] text-foreground">{value}</Text>
      <Text className="text-[13px] text-muted-foreground">{label}</Text>
    </>
  );
  return (
    <PageLink
      accessibilityLabel={`${value} ${label}${badge ? `, ${badge} ${badge === 1 ? 'avaliação pedida' : 'avaliações pedidas'}` : ''}`}
      onPress={onPress}
      style={stack ? undefined : { flexBasis: 0 }}
      className={`grow shrink gap-1 ${surface.card} p-3.5`}
    >
      {body}
    </PageLink>
  );
}
