import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { weekApi, weekRangeLabel, weekThemes, type WeekSummary } from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { ChipIcon, TABULAR, todayCard } from '@/components/today/parts';
import { Button, ErrorState, Skeleton, SkeletonGroup } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import {
  activeDaysLabel,
  previousWeekLine,
  THEME_VISUAL,
  WEEK_KEY,
  weekCardAction,
  weekStrip,
  weekToday,
} from '@/components/week/week-view';
import { colors } from '@/theme/colors';

/**
 * Sua semana (#390, prancha Al-S1): o intervalo, os dias ativos, a frase da
 * API e uma linha por tema com os 7 dias. Só frequência: nada de peso, kcal
 * ou o que a pessoa comeu, mesmo com o resumo trazendo esses números.
 */
export default function WeekScreen() {
  const week = useQuery({ queryKey: WEEK_KEY, queryFn: () => weekApi.get() });

  return (
    <Screen onRefresh={() => void week.refetch()} refreshing={week.isRefetching}>
      <View className="gap-4 px-6 pb-6 pt-2">
        {week.isPending ? (
          <SkeletonGroup label="Carregando sua semana">
            <Skeleton height={88} />
            <Skeleton height={76} />
            <Skeleton height={280} />
          </SkeletonGroup>
        ) : week.isError ? (
          <ErrorState error={week.error} onRetry={() => week.refetch()} />
        ) : (
          <WeekBody w={week.data} />
        )}
      </View>
    </Screen>
  );
}

function WeekBody({ w }: { w: WeekSummary }) {
  const strip = weekStrip(w, weekToday(w));
  const themes = weekThemes(w);
  // O card para o Instagram (Al-S6) é da #392: até lá o botão fica desligado.
  const card = weekCardAction();

  return (
    <>
      <View className="gap-1">
        <Text accessibilityRole="header" className="font-display text-h1 text-foreground">
          {weekRangeLabel(w.weekStart, w.weekEnd)}
        </Text>
        <Text className="font-sans-bold text-[15px] text-primary-text" style={TABULAR}>
          {activeDaysLabel(w)}
        </Text>
        <Text className="text-xs text-faint">{previousWeekLine(w)}</Text>
      </View>

      {w.summary ? <Text className="text-b2 text-muted-foreground">{w.summary}</Text> : null}

      <View
        accessibilityLabel={`Dias ativos: ${activeDaysLabel(w)}`}
        className="flex-row justify-between rounded-card bg-card px-3 py-3.5"
      >
        {strip.map((d) => (
          <View
            key={d.date}
            accessible
            accessibilityLabel={`${d.day}, ${d.future ? 'ainda não chegou' : d.active ? 'ativo' : 'sem registro'}`}
            className="items-center gap-1.5"
          >
            <Text className={cn('text-xs', d.today ? 'text-foreground' : 'text-faint')}>
              {d.letter}
            </Text>
            <View
              className={cn(
                'h-9 w-9 items-center justify-center rounded-full',
                d.active ? 'bg-primary' : 'bg-surface-3',
              )}
              style={[
                d.future ? { opacity: 0.4 } : null,
                d.today ? { borderWidth: 2, borderColor: colors.foreground } : null,
              ]}
            >
              <Text
                className={cn(
                  'font-sans-bold text-sm',
                  d.active ? 'text-primary-foreground' : 'text-muted-foreground',
                )}
                style={TABULAR}
              >
                {d.day}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View className={cn(todayCard, 'gap-0 p-0')}>
        {themes.map((t, i) => {
          const v = THEME_VISUAL[t.key];
          return (
            <View
              key={t.key}
              accessible
              accessibilityLabel={`${t.label}: ${t.detail}`}
              className="flex-row items-center gap-3 border-border px-4 py-3.5"
              style={i ? { borderTopWidth: 1 } : undefined}
            >
              <ChipIcon icon={v.icon} tone={v.tone} size={34} />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="font-sans-semibold text-[15px] text-foreground">{t.label}</Text>
                <Text numberOfLines={2} className="text-xs text-faint">
                  {t.detail}
                </Text>
              </View>
              <View className="flex-row gap-1">
                {t.marks.map((m, j) => (
                  <View
                    key={j}
                    className={cn('h-2 w-2 rounded-full', m ? 'bg-primary' : 'bg-surface-3')}
                    style={m === null ? { opacity: 0.4 } : undefined}
                  />
                ))}
              </View>
            </View>
          );
        })}
      </View>

      <View className="items-center gap-1.5">
        <Button
          size="xl"
          variant="secondary"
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
