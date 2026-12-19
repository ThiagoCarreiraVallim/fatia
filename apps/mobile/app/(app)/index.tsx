import { PageHeading } from '@/components/layout/page-focus';
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import type { ScrollView } from 'react-native';
import { useReducedMotion } from '@/theme/motion';
import { haptic } from '@/theme/haptics';
import { AccessibilityInfo, Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  goalsApi,
  goalsChipLabel,
  greetingLine,
  todayDateLine,
  INBOX_EMPTY_TOAST,
  progressApi,
  shareCardHref,
  usersApi,
  waterAddedToast,
  WATER_GLASS_ML,
  type TodaySummary,
} from '@fatia/api-client';
import { dashboardTodayKey, useToday } from '@/components/layout/use-today';
import { Screen } from '@/components/layout/screen';
import { headerButtonClass } from '@/components/layout/tab-header';
import { DrawerLayer, EmptyState, ErrorState, Skeleton, SkeletonGroup } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { BodyLogSheet } from '@/components/progress';
import {
  EventCard,
  KcalCard,
  NextWorkoutCard,
  PersonalGoalsCard,
  ReceivedPlanBanner,
  StepsTile,
  StreakTile,
  TodoCard,
  WaterTile,
  WeightTile,
} from '@/components/today/today-cards';
import { FirstStepsCard } from '@/components/today/first-steps-card';
import { AgendaTodayCards } from '@/components/agenda/agenda-extras';
import { HabitsTodayCard } from '@/components/habits/habits-today-card';
import { GoalsSheet } from '@/components/today/goals-sheet';
import { InboxSheet } from '@/components/today/inbox-sheet';
import { WaterSheet } from '@/components/today/water-sheet';
import { WeightSheet } from '@/components/today/weight-sheet';
import { colors } from '@/theme/colors';

/**
 * Hoje (prancha Al-H1-Hoje), espelho de `apps/web/src/app/(app)/page.tsx`.
 *
 * As folhas ficam aqui, irmãs do `<Screen>`, e não dentro dos cartões que as
 * abrem: o bottom sheet nativo não é portal e abriria com a altura do cartão,
 * rolando junto com o conteúdo. Ver `src/components/ui/drawer.tsx`.
 */

type Sheet = 'goals' | 'water' | 'weight' | 'steps' | 'inbox' | null;

function TilePair({ children }: { children: [ReactNode, ReactNode] }) {
  const { width, fontScale } = useWindowDimensions();
  if (width >= 350 && fontScale < 1.3) return <View className="flex-row gap-3">{children}</View>;
  // Cada quadrinho divide uma linha por flex-basis. Empilhados, cada um ganha sua própria linha.
  return (
    <View className="gap-3">
      <View className="flex-row">{children[0]}</View>
      <View className="flex-row">{children[1]}</View>
    </View>
  );
}

export default function TodayScreen() {
  const scrollRef = useRef<ScrollView>(null);
  const todoOffset = useRef(0);
  const todoHeading = useRef<ComponentRef<typeof Text>>(null);
  const reduced = useReducedMotion();
  function focusTasks() {
    scrollRef.current?.scrollTo({ y: todoOffset.current, animated: !reduced });
    const heading = todoHeading.current;
    if (heading) AccessibilityInfo.sendAccessibilityEvent(heading, 'focus');
  }
  const [sheet, setSheet] = useState<Sheet>(null);
  const [refreshing, setRefreshing] = useState(false);
  const qc = useQueryClient();
  const router = useRouter();
  const toast = useToast();

  const me = useQuery({ queryKey: ['users', 'me'], queryFn: () => usersApi.me() });
  // A data na chave: a aba fica montada e, na virada, o resumo é outro.
  const dashboardKey = dashboardTodayKey(useToday());
  const today = useQuery({ queryKey: dashboardKey, queryFn: () => progressApi.today() });
  // O `today()` só LÊ as conquistas; quem desbloqueia é esta chamada (ver a mesma nota no PWA).
  useQuery({
    queryKey: ['achievements', 'refresh'],
    queryFn: () => progressApi.refreshAchievements(),
  });
  const personal = useQuery({
    queryKey: ['goals', 'active'],
    queryFn: () => goalsApi.list({ status: 'active' }),
  });

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await qc.refetchQueries({ type: 'active' });
    } finally {
      setRefreshing(false);
    }
  }, [qc]);

  const data = today.data;
  const closeOn = (o: boolean) => {
    if (!o) setSheet(null);
  };

  // O "+" do cartão de água: um copo, e o total novo no toast.
  const addGlass = useMutation({
    mutationFn: () => progressApi.createWater({ ml: WATER_GLASS_ML }),
    onSuccess: () => {
      const total = (data?.water.todayMl ?? 0) + WATER_GLASS_ML;
      qc.setQueryData<TodaySummary>(dashboardKey, (old) =>
        old ? { ...old, water: { ...old.water, todayMl: total } } : old,
      );
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['water-logs'] });
      void qc.invalidateQueries({ queryKey: ['progress', 'water'] });
      haptic('confirmation');
      toast.show({ message: waterAddedToast(WATER_GLASS_ML, total) });
    },
    onError: () => toast.show({ message: 'Não deu para registrar a água. Tente de novo.' }),
  });

  function openInbox() {
    if (!data || data.inbox.unread === 0) {
      toast.show({ message: INBOX_EMPTY_TOAST });
      return;
    }
    setSheet('inbox');
  }

  const goals = data?.dailyGoals;
  const unread = (data?.inbox.unread ?? 0) > 0;

  return (
    <>
      <Screen scrollRef={scrollRef} onRefresh={refresh} refreshing={refreshing}>
        <View className="gap-4 px-6 pb-4 pt-2">
          {/* Topo (Al-H1): data e chip das metas, saudação, e o sino com ponto de não lido. */}
          <View className="mb-1.5 flex-row items-start gap-2">
            <View className="min-w-0 flex-1 gap-1">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text className="text-b2 text-muted-foreground">{todayDateLine()}</Text>
                {goals && goals.total > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Metas do dia: ${goals.met} de ${goals.total}`}
                    onPress={() => setSheet('goals')}
                    className="min-h-11 flex-row items-center gap-1.5 rounded-chip bg-card px-2.5"
                  >
                    <Icon name="target" size={16} color={colors.primaryText} />
                    <Text className="text-xs font-semibold text-muted-foreground">
                      {goalsChipLabel(goals.met, goals.total)}
                    </Text>
                  </Pressable>
                ) : goals ? (
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => router.push('/nutrition/goals')}
                    className="min-h-11 flex-row items-center gap-1.5 rounded-chip bg-card px-2.5"
                  >
                    <Icon name="target" size={16} color={colors.primaryText} />
                    <Text className="text-xs font-semibold text-muted-foreground">
                      Definir metas
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <PageHeading className="font-display text-[26px] leading-[30px] tracking-[-0.5px] text-foreground">
                {greetingLine(me.data?.name)}
              </PageHeading>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={unread ? 'Avisos, há avisos novos' : 'Avisos'}
              onPress={openInbox}
              hitSlop={4}
              className={headerButtonClass()}
            >
              <Icon name="bell" size={20} color={colors.foreground} />
              {unread ? (
                <View
                  className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-brand"
                  style={{ borderWidth: 2, borderColor: colors.card }}
                />
              ) : null}
            </Pressable>
          </View>

          {today.isLoading ? (
            <SkeletonGroup label="Carregando seu dia">
              <Skeleton height={176} />
              <TilePair>
                <Skeleton height={120} className="flex-1" width="auto" />
                <Skeleton height={120} className="flex-1" width="auto" />
              </TilePair>
              <Skeleton height={96} />
              <View className="flex-row gap-3">
                <Skeleton height={120} className="flex-1" width="auto" />
                <Skeleton height={120} className="flex-1" width="auto" />
              </View>
            </SkeletonGroup>
          ) : null}

          {today.error ? (
            <ErrorState error={today.error} onRetry={() => today.refetch()} />
          ) : data ? (
            <>
              <FirstStepsCard />
              {data.receivedPlan ? <ReceivedPlanBanner plan={data.receivedPlan} /> : null}
              {data.workout.sessionInProgress && <NextWorkoutCard workout={data.workout} />}
              {data.todo.count > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Para fazer, ${data.todo.count}`}
                  onPress={focusTasks}
                  className="min-h-11 flex-row items-center gap-2 self-start rounded-chip bg-card px-3"
                >
                  <Text className="text-sm font-semibold text-foreground">Para fazer</Text>
                  <View className="min-h-6 min-w-6 items-center justify-center rounded-pill bg-brand px-1.5">
                    <Text className="text-xs font-bold text-brand-foreground">
                      {data.todo.count}
                    </Text>
                  </View>
                  <Icon name="chevD" size={16} color={colors.mutedForeground} />
                </Pressable>
              ) : null}
              <KcalCard nutrition={data.nutrition} />
              <TilePair>
                <WaterTile
                  water={data.water}
                  onOpen={() => setSheet('water')}
                  onAdd={() => addGlass.mutate()}
                  adding={addGlass.isPending}
                />
                <WeightTile weight={data.weight} onOpen={() => setSheet('weight')} />
              </TilePair>
              {!data.workout.sessionInProgress && <NextWorkoutCard workout={data.workout} />}
              <HabitsTodayCard />
              <TilePair>
                <StepsTile steps={data.steps} onOpen={() => setSheet('steps')} />
                <StreakTile streak={data.streak} />
              </TilePair>
              {data.todo.count > 0 ? (
                <View
                  onLayout={(event) => {
                    todoOffset.current = event.nativeEvent.layout.y;
                  }}
                >
                  <TodoCard headingRef={todoHeading} todo={data.todo} />
                </View>
              ) : null}
              {data.nextEvent ? <EventCard event={data.nextEvent} /> : null}
              <AgendaTodayCards />
              <PersonalGoalsCard goals={personal.data} loading={personal.isLoading} />
            </>
          ) : today.isLoading ? null : (
            <EmptyState
              title="Sem resumo para hoje"
              description="Puxe a tela para baixo para tentar de novo."
            />
          )}
        </View>
      </Screen>

      <DrawerLayer>
        {data ? (
          <>
            <GoalsSheet
              open={sheet === 'goals'}
              onOpenChange={closeOn}
              goals={data.dailyGoals}
              onWater={() => setSheet('water')}
              onSteps={() => setSheet('steps')}
              onShare={() => {
                setSheet(null);
                router.push(shareCardHref('day') as never);
              }}
            />
            <WaterSheet
              open={sheet === 'water'}
              onOpenChange={closeOn}
              targetMl={data.water.targetMl ?? 2500}
            />
          </>
        ) : null}
        <WeightSheet open={sheet === 'weight'} onOpenChange={closeOn} />
        <BodyLogSheet open={sheet === 'steps'} initialKind="steps" onClose={() => setSheet(null)} />
        <InboxSheet open={sheet === 'inbox'} onOpenChange={closeOn} />
      </DrawerLayer>
    </>
  );
}
