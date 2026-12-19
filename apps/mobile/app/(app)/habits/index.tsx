import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { habitFromLabel, habitsApi, type Habit, type HabitsToday } from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { headerButtonClass } from '@/components/layout/tab-header';
import { HabitRow, HabitsRing } from '@/components/habits/habit-parts';
import { HABITS_KEY, removeHabit, replaceHabit } from '@/components/habits/habit-view';
import { useHabitLog } from '@/components/habits/use-habit-log';
import { TABULAR, todayCard } from '@/components/today/parts';
import { Button, ErrorState, LoadingState, useConfirm, useToast } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import { WEEK_KEY } from '@/components/week/week-view';
import { colors } from '@/theme/colors';

/**
 * Hábitos (#390, pranchas Al-S2 e Al-S2d): o progresso do dia, a lista com a
 * marca de um toque, os hábitos que a equipe mandou (aceitar, ajustar ou
 * recusar) e a biblioteca. Recusar é simples, sem motivo: a equipe só vê
 * "recusou".
 */
export default function HabitsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const list = useQuery({ queryKey: HABITS_KEY, queryFn: () => habitsApi.today() });
  const log = useHabitLog();

  const accept = useMutation({
    mutationFn: (h: Habit) => habitsApi.accept(h.id),
    onSuccess: (saved) => {
      qc.setQueryData<HabitsToday>(HABITS_KEY, (old) => (old ? replaceHabit(old, saved) : old));
      void qc.invalidateQueries({ queryKey: WEEK_KEY });
      toast.show({ message: 'Hábito aceito' });
    },
    onError: () => toast.show({ message: 'Não deu para aceitar. Tente de novo.' }),
  });
  const decline = useMutation({
    mutationFn: (h: Habit) => habitsApi.decline(h.id),
    onSuccess: (_r, h) => {
      qc.setQueryData<HabitsToday>(HABITS_KEY, (old) => (old ? removeHabit(old, h.id) : old));
      toast.show({ message: 'Hábito recusado' });
    },
    onError: () => toast.show({ message: 'Não deu para recusar. Tente de novo.' }),
  });

  const data = list.data;
  const busyPending = accept.isPending || decline.isPending;

  return (
    <Screen
      actions={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Novo hábito"
          onPress={() => router.push('/habits/new')}
          className={headerButtonClass('lime')}
        >
          <Icon name="plus" size={20} color={colors.primaryForeground} />
        </Pressable>
      }
      onRefresh={() => void list.refetch()}
      refreshing={list.isRefetching}
    >
      <View className="gap-4 px-6 pb-6 pt-2">
        {list.isPending ? <LoadingState /> : null}
        {list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : null}

        {data ? (
          <>
            {data.items.length > 0 ? (
              <View className="flex-row flex-wrap items-center justify-between">
                <View className="gap-1">
                  <Text
                    accessibilityLabel={`${data.done} de ${data.due} hábitos feitos hoje`}
                    className="font-display text-[44px] leading-[48px] text-foreground"
                    style={TABULAR}
                  >
                    {data.done}
                    <Text className="font-display text-[22px] text-muted-foreground">
                      {' '}
                      de {data.due}
                    </Text>
                  </Text>
                  <Text className="text-b3 text-muted-foreground">
                    {data.due > 0 && data.done >= data.due ? 'dia completo!' : 'hoje'}
                  </Text>
                </View>
                <HabitsRing done={data.done} due={data.due} />
              </View>
            ) : null}

            {data.pending.length > 0 ? (
              <View className="gap-2">
                <Text accessibilityRole="header" className="font-sans-bold text-foreground">
                  Da equipe
                </Text>
                {data.pending.map((h) => (
                  <View key={h.id} className={cn(todayCard, 'gap-2.5')}>
                    <View className="self-start rounded-chip bg-muted px-2.5 py-1">
                      <Text className="text-xs font-semibold text-muted-foreground">
                        {habitFromLabel(h) ?? 'Da equipe'} · você pode ajustar ou recusar
                      </Text>
                    </View>
                    <Text className="font-sans-bold text-[17px] text-foreground">
                      {h.emoji ? `${h.emoji} ` : ''}
                      {h.name}
                    </Text>
                    <Text className="text-xs text-faint">
                      {[h.targetLabel, h.frequencyLabel, h.suggestedReminderTime]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      <Button
                        size="xs"
                        className="min-h-11 px-3"
                        disabled={busyPending}
                        loading={accept.isPending && accept.variables?.id === h.id}
                        onPress={() => accept.mutate(h)}
                      >
                        Aceitar
                      </Button>
                      <Button
                        size="xs"
                        className="min-h-11 px-3"
                        variant="secondary"
                        disabled={busyPending}
                        onPress={() => router.push(`/habits/${h.id}?accept=1`)}
                      >
                        Ajustar
                      </Button>
                      <Button
                        size="xs"
                        className="min-h-11 px-3"
                        variant="ghost"
                        disabled={busyPending}
                        onPress={() =>
                          confirm({
                            title: 'Recusar este hábito?',
                            description: 'A equipe só vê que você recusou. Não precisa explicar.',
                            confirmLabel: 'Recusar',
                            destructive: true,
                            onConfirm: () => decline.mutate(h),
                          })
                        }
                      >
                        Recusar
                      </Button>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {data.items.length > 0 ? (
              <View className="gap-2">
                {data.items.map((h) => (
                  <HabitRow
                    key={h.id}
                    habit={h}
                    busy={log.isPending && log.variables?.habit.id === h.id}
                    onToggle={() => log.mutate({ habit: h, date: data.date })}
                    onOpen={() => router.push(`/habits/${h.id}`)}
                  />
                ))}
              </View>
            ) : data.pending.length === 0 ? (
              <Text className="text-b2 text-muted-foreground">
                Nenhum hábito ainda. Escolha um da biblioteca ou toque no + para criar o seu.
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/habits/new')}
              className="self-start py-2"
            >
              <Text className="font-sans-bold text-[15px] text-primary-text">
                Biblioteca de hábitos
              </Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </Screen>
  );
}
