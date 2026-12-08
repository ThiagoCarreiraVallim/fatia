import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { CalendarDays, ChevronRight, Heart, History, Plus, Timer, Zap } from 'lucide-react-native';
import {
  blockRow,
  initialsOf,
  planCardInfo,
  planOffersApi,
  receivedOfferBanner,
  planExercisePreview,
  planMuscleBars,
  QUICK_TEMPLATES,
  quickTemplateMuscles,
  trainingWeekLabel,
  workoutApi,
  type QuickTemplate,
  type TrainingWeek,
  type WorkoutPlan,
} from '@fatia/api-client';
import { MuscleDiagram } from '@/components/workout/muscle-diagram';
import { WorkoutCardsCarousel } from '@/components/workout/cards/workout-cards';
import { Screen } from '@/components/layout/screen';
import { Carousel, ErrorState, Skeleton, SkeletonGroup } from '@/components/ui';
import { BlockTimeline } from '@/components/workout/block-timeline';
import {
  emptyTrainingWeek,
  followTodayWeek,
  groupColorName,
  weekChips,
} from '@/components/workout/workout-home';
import { WeekPager } from '@/components/ui/week-pager';
import { mondayOf } from '@/components/ui/week-pager-math';
import { useToday } from '@/components/layout/use-today';
import { colors } from '@/theme/colors';
import { HeaderButton, TabHeader } from '@/components/layout/tab-header';
import { cn } from '@/components/ui/utils';

/**
 * A aba Treino do redesign (prancha `Al-T1-Treino`, #377): a semana, os cards,
 * os planos da pessoa e os outros jeitos de treinar.
 *
 * O treino em andamento não tem mais aviso aqui: a barra acima da navegação
 * (`ActiveWorkoutBar`, prancha `Al-T1b`) já leva a ele em qualquer tela. E
 * começar outro com um aberto cai no aberto (`useStartSession`, 409).
 *
 * "Livre" e "Só cardio" levam ao Treino livre (Al-T17b, #381), que monta
 * antes de começar: o relógio só anda no "Iniciar treino".
 */

function SectionTitle({ children, action }: { children: string; action?: React.ReactNode }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text
        accessibilityRole="header"
        className="font-display-semibold text-[17px] text-foreground"
      >
        {children}
      </Text>
      {action}
    </View>
  );
}

/**
 * A faixa da semana (prancha Al-T1), no desenho do `DayStrip` da Nutrição:
 * hoje em verde, os dias treinados (e o do treino aberto) contornados. Arrasta
 * de semana em semana (#479) com o mesmo `WeekPager` da Nutrição; a semana
 * atual vem do resumo dos músculos, as outras de `GET /workout/week`.
 */
function WeekRow({
  current,
  activeSessionId,
}: {
  current: TrainingWeek;
  activeSessionId?: string;
}) {
  const today = useToday();
  const [anchor, setAnchor] = useState(today);
  // A aba fica montada: na virada do dia, a semana de hoje vai para o novo hoje.
  const [seenToday, setSeenToday] = useState(today);
  if (today !== seenToday) {
    setSeenToday(today);
    setAnchor(followTodayWeek(anchor, seenToday, today));
  }
  const shown = useTrainingWeek(mondayOf(anchor), current, today);
  return (
    <View className="gap-2.5">
      <View className="flex-row items-baseline justify-between">
        <Text
          accessibilityRole="header"
          className="font-display-semibold text-[17px] text-foreground"
        >
          Semana
        </Text>
        <Text className="text-[13px] text-muted-foreground">{trainingWeekLabel(shown)}</Text>
      </View>
      <WeekPager
        anchor={anchor}
        today={today}
        onAnchorChange={setAnchor}
        bleed={20}
        renderWeek={(monday) => (
          <WeekChips
            monday={monday}
            current={current}
            today={today}
            activeSessionId={activeSessionId}
          />
        )}
      />
    </View>
  );
}

/** A semana da segunda `monday`: a atual sem ir ao servidor; enquanto carrega, sem marcas. */
function useTrainingWeek(monday: string, current: TrainingWeek, today: string): TrainingWeek {
  const isCurrent = monday === current.start;
  const week = useQuery({
    queryKey: ['workout', 'week', monday],
    queryFn: () => workoutApi.getTrainingWeek(monday),
    enabled: !isCurrent,
  });
  if (isCurrent) return current;
  return week.data ?? emptyTrainingWeek(monday, today);
}

function WeekChips({
  monday,
  current,
  today,
  activeSessionId,
}: {
  monday: string;
  current: TrainingWeek;
  today: string;
  activeSessionId?: string;
}) {
  const router = useRouter();
  const chips = weekChips(useTrainingWeek(monday, current, today));
  return (
    <View className="flex-row justify-between gap-1.5">
      {chips.map((chip) => {
        const target =
          chip.state === 'active' && activeSessionId
            ? `/workout/session/${activeSessionId}`
            : chip.state === 'trained'
              ? '/workout/history'
              : null;
        const outlined = !chip.today && chip.state !== 'rest';
        return (
          <Pressable
            key={chip.date}
            accessibilityRole={target ? 'button' : 'text'}
            accessibilityLabel={chip.label}
            disabled={!target}
            onPress={() => target && router.push(target as never)}
            className={cn(
              'h-16 flex-1 items-center justify-center gap-0.5 rounded-field',
              chip.today ? 'bg-primary' : 'bg-muted',
            )}
            style={
              outlined ? { borderWidth: 1.5, borderColor: `${colors.primaryText}80` } : undefined
            }
          >
            <Text
              className={cn(
                'font-sans-semibold text-xs',
                chip.today ? 'text-primary-foreground' : 'text-faint',
              )}
            >
              {chip.letter}
            </Text>
            <Text
              className={cn(
                'font-display-semibold text-base',
                chip.today ? 'text-primary-foreground' : 'text-foreground',
              )}
            >
              {chip.day}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MuscleShareBar({ plan }: { plan: WorkoutPlan }) {
  const bars = planMuscleBars(plan);
  if (bars.length === 0) return <View className="h-1.5 rounded-full bg-muted" />;
  return (
    <View className="h-1.5 flex-row gap-0.5 overflow-hidden rounded-full">
      {bars.map((b) => (
        <View
          key={b.group}
          style={{ flex: b.share, backgroundColor: colors[groupColorName(b.group)] }}
        />
      ))}
    </View>
  );
}

/** O cartão do plano (prancha Al-T1): nome e "SEU", resumo, prévia e a barra de músculos. */
function PlanCard({ plan, width }: { plan: WorkoutPlan; width: number }) {
  const router = useRouter();
  const info = planCardInfo(plan);
  const preview = planExercisePreview(plan);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.name}, ${info}`}
      onPress={() => router.push(`/workout/plans/${plan.id}`)}
      style={{ width }}
      className="gap-2.5 rounded-card bg-card p-4 active:opacity-80"
    >
      <View className="flex-row items-center justify-between gap-2">
        <Text numberOfLines={1} className="flex-1 font-sans-bold text-[17px] text-foreground">
          {plan.name}
        </Text>
        <View
          className="rounded-pill px-2.5 py-0.5"
          style={{ backgroundColor: `${colors.primary}29` }}
        >
          <Text className="font-sans-extrabold text-[11px] uppercase tracking-wide text-primary">
            Seu
          </Text>
        </View>
      </View>
      <Text numberOfLines={1} className="text-[13px] text-muted-foreground">
        {info}
      </Text>
      {preview ? (
        <Text numberOfLines={1} className="text-sm text-foreground">
          {preview}
        </Text>
      ) : null}
      <View className="mt-auto">
        <MuscleShareBar plan={plan} />
      </View>
    </Pressable>
  );
}

function NewPlanCard({ width }: { width: number }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Novo plano"
      onPress={() => router.push('/workout/plans/new')}
      style={{ width, borderWidth: 1.5, borderColor: colors.borderStrong }}
      className="items-center justify-center gap-2 rounded-card p-4 active:opacity-80"
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-muted">
        <Plus size={16} color={colors.foreground} />
      </View>
      <Text className="font-sans-bold text-sm text-foreground">Novo plano</Text>
    </Pressable>
  );
}

/** Um jeito de começar (prancha Al-T1): ícone num quadrado de cor, nome e dica. */
function WayCard({
  title,
  subtitle,
  icon: Icon,
  tone,
  disabled,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: typeof Plus;
  tone: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      className="min-w-0 flex-1 flex-row items-center gap-2.5 rounded-[18px] bg-card p-3 active:opacity-80"
      style={disabled ? { opacity: 0.6 } : undefined}
    >
      <View
        className="h-9 w-9 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${tone}29` }}
      >
        <Icon size={16} color={tone} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="font-sans-bold text-sm text-foreground">{title}</Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * O bloco numa linha (prancha Al-T1: "Bloco hipertrofia · semana 2 de 4" e as
 * barras de volume). O toque abre o detalhe e o encerrar, ou o montar sem bloco.
 */
function BlockRow() {
  const [open, setOpen] = useState(false);
  const block = useQuery({
    queryKey: ['workout', 'block'],
    queryFn: () => workoutApi.getActiveBlock(),
    retry: false,
  });
  if (block.isLoading) {
    return (
      <SkeletonGroup label="Carregando o bloco">
        <Skeleton height={56} />
      </SkeletonGroup>
    );
  }
  const row = block.data ? blockRow(block.data) : null;
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={row ? `${row.title}, ${row.detail}` : 'Periodização em blocos'}
        onPress={() => setOpen((v) => !v)}
        className="flex-row items-center gap-3 rounded-card bg-card px-4 py-3.5 active:opacity-80"
      >
        <View className="min-w-0 flex-1">
          <Text className="font-sans-bold text-sm text-foreground">
            {row ? row.title : 'Periodização em blocos'}
          </Text>
          <Text className="text-xs text-muted-foreground">
            {row ? row.detail : 'de 3 a 6 semanas, com deload no fim'}
          </Text>
        </View>
        {row ? (
          <View className="h-7 flex-row items-end gap-1">
            {row.bars.map((b, i) => (
              <View
                key={i}
                className="w-2.5 rounded-[3px]"
                style={{
                  height: `${Math.max(0.3, b.ratio) * 100}%`,
                  backgroundColor: b.reached ? colors.primary : colors.surface3,
                }}
              />
            ))}
          </View>
        ) : null}
        <View style={open ? { transform: [{ rotate: '90deg' }] } : undefined}>
          <ChevronRight size={16} color={colors.faintForeground} />
        </View>
      </Pressable>
      {open ? <BlockTimeline /> : null}
    </View>
  );
}

function QuickCard({ template, width }: { template: QuickTemplate; width: number }) {
  const router = useRouter();

  // Capa à moda do Befit, igual ao PWA: o corpo com os músculos do treino em
  // verde, no lugar do ícone genérico. Diz de relance o que o treino pega.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${template.title}. ${template.level}, ${template.duration}, ${template.location}`}
      onPress={() => router.push(`/workout/quick/${template.id}`)}
      style={{ width }}
      className="h-36 flex-row overflow-hidden rounded-card bg-card active:opacity-80"
    >
      <View className="flex-1 justify-end p-4">
        <Text className="text-eb font-sans-bold uppercase text-primary">{template.level}</Text>
        <Text className="mt-1 font-display text-base leading-tight text-foreground">
          {template.title}
        </Text>
        <Text className="mt-1 text-xs text-muted-foreground">
          {template.duration} · {template.location}
        </Text>
      </View>
      <View
        className="justify-center pr-3"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <MuscleDiagram primaryMuscles={quickTemplateMuscles(template)} view="both" width={44} />
      </View>
    </Pressable>
  );
}

export default function WorkoutScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();

  const active = useQuery({
    queryKey: ['workout', 'active'],
    queryFn: () => workoutApi.getActiveSession(),
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // A mesma chave do carrossel: uma ida ao servidor para os dois.
  const summary = useQuery({
    queryKey: ['workout', 'muscles', 'week'],
    queryFn: () => workoutApi.getWeeklyMuscleSummary(),
  });

  const plans = useQuery({
    queryKey: ['workout', 'plans'],
    queryFn: () => workoutApi.listPlans(),
  });

  // Plano recebido da equipe esperando resposta (#379): o aviso no topo.
  const offers = useQuery({
    queryKey: ['plan-offers'],
    queryFn: () => planOffersApi.list(),
  });
  const pendingOffers = offers.data?.pending ?? [];

  const planWidth = Math.min(240, Math.round((width - 40) * 0.62));
  const quickCardWidth = Math.round((width - 40) * 0.7);

  return (
    <Screen
      refreshing={active.isRefetching || plans.isRefetching || summary.isRefetching}
      onRefresh={() => {
        void offers.refetch();
        void active.refetch();
        void plans.refetch();
        void summary.refetch();
      }}
    >
      <View className="gap-6 px-5 pb-4 pt-2">
        <TabHeader title="Treino">
          <HeaderButton label="Agenda" onPress={() => router.push('/workout/agenda' as Href)}>
            <CalendarDays size={20} color={colors.foreground} />
          </HeaderButton>
          <HeaderButton
            label="Histórico de treinos"
            onPress={() => router.push('/workout/history')}
          >
            <History size={20} color={colors.foreground} />
          </HeaderButton>
          <HeaderButton label="Novo plano" onPress={() => router.push('/workout/plans/new')}>
            <Plus size={22} color={colors.foreground} />
          </HeaderButton>
        </TabHeader>
        {pendingOffers.map((offer) => {
          const banner = receivedOfferBanner(offer);
          return (
            <Pressable
              key={offer.id}
              accessibilityRole="link"
              accessibilityLabel={`${banner.title}. ${banner.sub}`}
              onPress={() => router.push(offer.href as Href)}
              className="flex-row items-center gap-3 rounded-card bg-card px-3.5 py-3 active:opacity-80"
              style={{ borderWidth: 1, borderColor: `${colors.water}59` }}
            >
              <View
                className="h-7 w-7 items-center justify-center rounded-full"
                style={{ backgroundColor: `${colors.water}2e` }}
              >
                <Text className="font-sans-extrabold text-[11px]" style={{ color: colors.water }}>
                  {initialsOf(offer.authorName)}
                </Text>
              </View>
              <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-sm text-foreground">
                  {banner.title}
                </Text>
                <Text numberOfLines={1} className="text-xs text-muted-foreground">
                  {banner.sub}
                </Text>
              </View>
              <View
                className="h-[22px] justify-center rounded-pill px-[9px]"
                style={{ backgroundColor: `${colors.info}1a` }}
              >
                <Text className="font-sans-extrabold text-[11px] uppercase tracking-wide text-info">
                  {offer.kind === 'update' ? 'nova versão' : 'novo'}
                </Text>
              </View>
            </Pressable>
          );
        })}

        {summary.data?.week ? (
          <WeekRow current={summary.data.week} activeSessionId={active.data?.id} />
        ) : null}

        <WorkoutCardsCarousel />

        <View className="gap-3">
          <SectionTitle
            action={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver todos os planos"
                onPress={() => router.push('/workout/plans')}
                className="min-h-[44px] justify-center px-1"
              >
                <Text className="font-sans-bold text-[13px] text-primary-text">Ver todos</Text>
              </Pressable>
            }
          >
            Seus planos
          </SectionTitle>

          {plans.isLoading ? (
            <SkeletonGroup label="Carregando seus planos" className="flex-row gap-2.5">
              <Skeleton height={150} width={planWidth} />
              <Skeleton height={150} width={planWidth} />
            </SkeletonGroup>
          ) : null}
          {plans.isError ? (
            <ErrorState error={plans.error} onRetry={() => void plans.refetch()} />
          ) : null}

          {plans.data ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="-mx-5"
              contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}
            >
              {/* Os circuitos têm o atalho deles em "Outros jeitos de treinar". */}
              {plans.data
                .filter((plan) => plan.kind !== 'CIRCUIT')
                .map((plan) => (
                  <PlanCard key={plan.id} plan={plan} width={planWidth} />
                ))}
              <NewPlanCard width={plans.data.length ? 140 : planWidth} />
            </ScrollView>
          ) : null}
        </View>

        <View className="gap-3">
          <SectionTitle>Outros jeitos de treinar</SectionTitle>
          {/* Modelos entra com a #379. */}
          <View className="flex-row gap-2">
            <WayCard
              title="Livre"
              subtitle="monte na hora"
              icon={Zap}
              tone={colors.primaryText}
              onPress={() => router.push('/workout/free' as Href)}
            />
            <WayCard
              title="Só cardio"
              subtitle="esteira, bike…"
              icon={Heart}
              tone={colors.danger}
              onPress={() => router.push('/workout/free?add=cardio' as Href)}
            />
          </View>
          <View className="flex-row gap-2">
            {/* Quem já tem circuito cai na lista deles (Al-T6); quem não tem, no Novo circuito. */}
            <WayCard
              title="Circuito"
              subtitle="AMRAP, EMOM"
              icon={Timer}
              tone={colors.warning}
              onPress={() =>
                router.push(
                  (plans.data?.some((p) => p.kind === 'CIRCUIT')
                    ? '/workout/plans?tab=circuitos'
                    : '/workout/circuits/new') as Href,
                )
              }
            />
            <View className="flex-1" />
          </View>
        </View>

        <BlockRow />

        {/* Os treinos rápidos não estão na prancha (os "Modelos" da #379 tomam o
            lugar deles): ficam no fim, depois do bloco, para não sumirem antes. */}
        <View className="gap-3">
          <SectionTitle>Treinos rápidos</SectionTitle>
          <Carousel
            bleed={20}
            data={QUICK_TEMPLATES}
            itemWidth={quickCardWidth}
            keyExtractor={(t) => t.id}
            renderItem={({ item }) => <QuickCard template={item} width={quickCardWidth} />}
          />
        </View>
      </View>
    </Screen>
  );
}
