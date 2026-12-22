import { useState } from 'react';
import { haptic } from '@/theme/haptics';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import {
  achievementDetail,
  achievementIcon,
  achievementTally,
  isAchievementUnlocked,
  progressApi,
} from '@fatia/api-client';
import { surface, type IconName } from '@fatia/design';
import { Screen } from '@/components/layout/screen';
import { ErrorState, LoadingState, Ring, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/**
 * Conquistas (prancha Al-G11, #382) — réplica de
 * `apps/web/src/components/progress/achievements-screen.tsx`.
 */
export default function AchievementsScreen() {
  const query = useQuery({
    queryKey: ['achievements', 'list'],
    // O GET só lê; a reavaliação (POST, idempotente) grava o que já vale, como no Hoje.
    queryFn: async () => {
      await progressApi.refreshAchievements();
      return progressApi.listAchievements();
    },
  });
  const list = query.data ?? [];
  const { fontScale, width } = useWindowDimensions();
  const itemWidth = fontScale > 1.6 ? '100%' : width < 365 || fontScale > 1.15 ? '50%' : '33.333%';
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected =
    list.find((a) => a.key === selectedKey) ?? list.find(isAchievementUnlocked) ?? list[0];
  const tally = achievementTally(list);

  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <View className="gap-3 px-4 pb-8 pt-2">
        {query.isLoading ? <LoadingState label="Carregando as conquistas…" /> : null}
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : null}

        {query.data ? (
          <>
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 gap-1">
                <Text className="font-display text-[40px] leading-[44px] text-foreground">
                  {tally.got}
                  <Text className="font-sans-semibold text-[17px] text-muted-foreground">
                    {' '}
                    de {tally.total}
                  </Text>
                </Text>
                <Text className="text-[13px] text-muted-foreground">desbloqueadas</Text>
              </View>
              <Ring value={tally.got} max={tally.total} size={64} stroke={7} label="conquistas">
                <View />
              </Ring>
            </View>

            <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
              {list.map((a) => {
                const unlocked = isAchievementUnlocked(a);
                const on = selected?.key === a.key;
                return (
                  <View key={a.key} style={{ width: itemWidth, padding: 4 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${a.title}, ${unlocked ? 'desbloqueada' : 'bloqueada'}`}
                      accessibilityState={{ selected: on }}
                      accessibilityHint={on ? achievementDetail(a).text : undefined}
                      onPress={() => {
                        if (!on) haptic('selection');
                        setSelectedKey(a.key);
                      }}
                      className={cn(
                        surface.card,
                        'grow items-center gap-2 px-2 py-3.5',
                        on && 'border-primary-text border-t-primary-text',
                      )}
                    >
                      <View
                        className={cn(
                          'h-12 w-12 items-center justify-center rounded-full',
                          unlocked ? 'bg-primary/10' : 'bg-surface-3',
                        )}
                      >
                        <Icon
                          name={unlocked ? (achievementIcon(a.key) as IconName) : 'lock'}
                          size={22}
                          color={unlocked ? colors.primaryText : colors.mutedForeground}
                        />
                      </View>
                      <Text
                        className={cn(
                          'text-center font-sans-semibold text-[13px] leading-[18px]',
                          unlocked ? 'text-foreground' : 'text-muted-foreground',
                        )}
                      >
                        {a.title}
                      </Text>
                      {on ? (
                        <Text
                          accessibilityLiveRegion="polite"
                          className="text-center text-[13px] text-muted-foreground"
                        >
                          {achievementDetail(a).text}
                        </Text>
                      ) : null}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}
