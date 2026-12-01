import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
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
import { WEEK_KEY, weekCardAction, weekStrip, weekToday } from '@/components/week/week-view';
import { colors } from '@/theme/colors';
import { listEntering } from '@/theme/motion';

/**
 * Sua semana (#390, prancha Al-S1): a semana anda para trás e volta até a de
 * hoje; "6/7" dias ativos comparados com a anterior, os 7 dias, quatro
 * cartões e o card para o Instagram (desligado até a #392). Só frequência:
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
      <View className="gap-4 px-6 pb-6 pt-2">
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
      hitSlop={6}
      onPress={onPress}
      className="h-9 w-9 items-center justify-center rounded-full bg-card"
      style={disabled ? { opacity: 0.3 } : undefined}
    >
      <Icon name={icon} size={16} color={colors.foreground} />
    </Pressable>
  );
}

function WeekBody({ w, onWeek }: { w: WeekSummary; onWeek: (date: string) => void }) {
  const strip = weekStrip(w, weekToday(w));
  // O card para o Instagram (Al-S6) é da #392: até lá o botão fica desligado.
  const card = weekCardAction();

  return (
    <>
      <View className="flex-row items-center justify-center gap-1">
        <NavButton
          label="Semana anterior"
          icon="chevL"
          onPress={() => onWeek(shiftWeek(w.weekStart, -1))}
        />
        <Text className="min-w-[128px] text-center text-b2 text-muted-foreground" style={TABULAR}>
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
              className={cn(
                'h-[62px] flex-1 items-center justify-center gap-0.5 rounded-2xl',
                today ? 'bg-primary' : 'bg-card',
              )}
              style={[
                d.active && !today
                  ? { borderWidth: 1.5, borderColor: colors.primary + '73' }
                  : null,
                d.future ? { opacity: 0.5 } : null,
              ]}
            >
              <Text
                className={cn(
                  'font-sans-semibold text-[11px]',
                  today ? 'text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                {d.letter}
              </Text>
              <Text
                className={cn(
                  'font-sans-bold text-[15px]',
                  today ? 'text-primary-foreground' : 'text-foreground',
                )}
                style={TABULAR}
              >
                {d.day}
              </Text>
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
            style={{ width: '47.5%' }}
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

      <View className="items-center gap-1.5">
        <Button
          size="xl"
          className="w-full"
          disabled={card.disabled}
          accessibilityHint={card.caption ?? undefined}
        >
          {card.label}
        </Button>
        {card.caption ? <Text className="text-xs text-faint">{card.caption}</Text> : null}
      </View>
    </>
  );
}
