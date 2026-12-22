import { haptic } from '@/theme/haptics';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  shareCardHref,
  shiftWeek,
  weekActiveLine,
  weekApi,
  weekRangeLabel,
  weekStats,
  type WeekSummary,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { TABULAR, todayCard } from '@/components/today/parts';
import { Button, ErrorState, Skeleton, SkeletonGroup } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import { WEEK_KEY, weekStrip, weekToday } from '@/components/week/week-view';
import { colors } from '@/theme/colors';
import { listEntering } from '@/theme/motion';

/**
 * Sua semana (#390, prancha Al-S1): a semana anda para trás e volta até a de
 * hoje; "6/7" dias ativos comparados com a anterior, os 7 dias, quatro
 * cartões e o card para o Instagram (#392). Só frequência:
 * nada de peso nem o que a pessoa comeu.
 */
export default function WeekScreen() {
  const [date, setDate] = useState<string | undefined>(undefined);
  const week = useQuery({
    queryKey: [...WEEK_KEY, date ?? 'today'],
    queryFn: () => weekApi.get(date),
    placeholderData: keepPreviousData,
  });

  return (
    <Screen onRefresh={() => void week.refetch()} refreshing={week.isRefetching}>
      <View className="gap-4 px-4 pb-6 pt-2">
        {week.isPending ? (
          <SkeletonGroup label="Carregando sua semana">
            <Skeleton height={140} />
            <Skeleton height={62} />
            <Skeleton height={220} />
          </SkeletonGroup>
        ) : week.isError ? (
          <ErrorState error={week.error} onRetry={() => week.refetch()} />
        ) : (
          <WeekBody w={week.data} onWeek={setDate} />
        )}
      </View>
    </Screen>
  );
}

function NavButton({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: 'chevL' | 'chevR';
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic('selection');
        onPress();
      }}
      className="h-11 w-11 items-center justify-center rounded-full bg-card"
      style={disabled ? { opacity: 0.3 } : undefined}
    >
      <Icon name={icon} size={16} color={colors.foreground} />
    </Pressable>
  );
}

function WeekBody({ w, onWeek }: { w: WeekSummary; onWeek: (date: string) => void }) {
  const strip = weekStrip(w, weekToday(w));

  return (
    <>
      <View className="flex-row items-center justify-center gap-1">
        <NavButton
          label="Semana anterior"
          icon="chevL"
          onPress={() => onWeek(shiftWeek(w.weekStart, -1))}
        />
        <Text className="shrink text-center text-b2 text-muted-foreground" style={TABULAR}>
          {weekRangeLabel(w.weekStart, w.weekEnd)}
        </Text>
        <NavButton
          label="Próxima semana"
          icon="chevR"
          disabled={w.isCurrent}
          onPress={() => onWeek(shiftWeek(w.weekStart, 1))}
        />
      </View>

      <View className="gap-1">
        <Text className="font-sans-bold text-xs uppercase tracking-[1px] text-primary-text">
          Sua semana
        </Text>
        <Animated.View
          key={w.weekStart}
          entering={ZoomIn.springify().damping(14).reduceMotion(ReduceMotion.System)}
        >
          <Text
            accessibilityLabel={`${w.activeDays} de ${w.totalDays} dias ativos`}
            className="font-display text-[96px] leading-[92px] text-foreground"
            style={[TABULAR, { letterSpacing: -4 }]}
          >
            {w.activeDays}
            <Text className="font-display text-[40px] text-muted-foreground">/{w.totalDays}</Text>
          </Text>
        </Animated.View>
        <Text className="font-sans-bold text-[17px] text-foreground">{weekActiveLine(w)}</Text>
        {w.summary ? <Text className="text-xs text-faint">{w.summary}</Text> : null}
      </View>

      <View accessibilityLabel="Dias da semana" className="flex-row gap-1.5">
        {strip.map((d) => {
          const today = d.today && w.isCurrent;
          return (
            <View
              key={d.date}
              accessible
              accessibilityLabel={`${d.letter} ${d.day}: ${d.future ? 'ainda não chegou' : d.active ? 'dia ativo' : 'sem registro'}`}
              className="flex-1 items-center justify-start gap-1"
            >
              <Text className="font-sans-semibold text-[12px] text-muted-foreground">
                {d.letter}
              </Text>
              <View
                className={cn(
                  'aspect-square w-full max-w-[42px] items-center justify-center rounded-full border',
                  today
                    ? 'border-primary bg-primary'
                    : d.active
                      ? 'border-primary-text bg-card'
                      : d.future
                        ? 'border-border'
                        : 'border-border-strong bg-card',
                )}
              >
                <Text
                  className={cn(
                    'font-sans-bold text-[14px]',
                    today ? 'text-primary-foreground' : 'text-foreground',
                  )}
                  style={TABULAR}
                >
                  {d.day}
                </Text>
              </View>
              {d.active ? <View className="h-1.5 w-1.5 rounded-full bg-primary-text" /> : null}
            </View>
          );
        })}
      </View>

      <View className="flex-row flex-wrap gap-3">
        {weekStats(w).map((s, i) => (
          <Animated.View
            key={s.key}
            entering={listEntering(i + 2)}
            className={cn(todayCard, 'gap-1')}
            style={{ flexGrow: 1, flexBasis: 138 }}
          >
            <Text className="font-display text-[26px] text-foreground" style={TABULAR}>
              {s.value}
            </Text>
            <Text className="text-b3 text-muted-foreground">{s.label}</Text>
            {s.delta ? (
              <View className="mt-1 rounded-chip bg-primary/15 px-2 py-0.5">
                <Text className="font-sans-bold text-xs text-primary-text">{s.delta}</Text>
              </View>
            ) : null}
          </Animated.View>
        ))}
      </View>

      {/* O card para o Instagram (Al-S6, #392), aberto na semana que está na tela. */}
      <Button
        size="xl"
        className="w-full"
        onPress={() => router.push(shareCardHref('week', { date: w.weekStart }) as never)}
      >
        Criar card para o Instagram
      </Button>
    </>
  );
}
