import { surface } from '@fatia/design';
import { PageLink } from '@/components/layout/page-focus';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentHighlights,
  assessmentKeys,
  assessmentsApi,
  authorLine,
  initialsOf,
  requestDueLine,
  requestHeadline,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { HeaderButton } from '@/components/layout/tab-header';
import { Button, EmptyState, ErrorState, LoadingState, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/**
 * Avaliações (prancha Al-G2, #383) — réplica de
 * `apps/web/src/components/progress/assessments/assessments-screen.tsx`.
 */
export default function AssessmentsScreen() {
  const router = useRouter();
  const list = useQuery({ queryKey: assessmentKeys.list(), queryFn: () => assessmentsApi.list() });
  const requests = useQuery({
    queryKey: assessmentKeys.requests(),
    queryFn: () => assessmentsApi.requests(),
  });
  const items = list.data?.assessments ?? [];
  const go = (href: string) => router.push(href as never);

  return (
    <Screen
      actions={
        <HeaderButton
          label="Nova avaliação"
          variant="lime"
          onPress={() => go('/progress/assessments/new')}
        >
          <Icon name="plus" color={colors.primaryForeground} />
        </HeaderButton>
      }
      onRefresh={() => {
        void list.refetch();
        void requests.refetch();
      }}
      refreshing={list.isRefetching}
    >
      <View className="gap-3 px-4 pb-8 pt-2">
        {(requests.data ?? []).map((r) => (
          <PageLink
            key={r.id}

            accessibilityLabel={`${requestHeadline(r)}. ${requestDueLine(r)}. Fazer`}
            onPress={() => go(`/progress/assessments/requests/${r.id}`)}
            className="flex-row items-center gap-3 rounded-card border border-warning/45 bg-warning/10 p-4"
          >
            <View className="min-h-8 min-w-8 p-1 items-center justify-center rounded-full bg-info/25">
              <Text className="font-sans-bold text-[11px] text-info">
                {initialsOf(r.requestedByName ?? r.groupName)}
              </Text>
            </View>
            <View className="min-w-0 flex-1">
              <Text className="font-sans-bold text-[15px] text-foreground">
                {requestHeadline(r)}
              </Text>
              <Text className="text-[13px] text-muted-foreground">{requestDueLine(r)}</Text>
            </View>
            <View className="rounded-chip bg-primary px-3.5 py-2">
              <Text className="font-sans-bold text-[13px] text-primary-foreground">Fazer</Text>
            </View>
          </PageLink>
        ))}
        {(list.data?.toConfirm ?? []).map((a) => (
          <PageLink
            key={a.id}

            onPress={() => go(`/progress/assessments/${a.id}`)}
            className="flex-row items-center gap-3 rounded-card border border-info/45 bg-info/10 p-4"
          >
            <Icon name="ruler" color={colors.info} />
            <View className="min-w-0 flex-1">
              <Text className="font-sans-bold text-[15px] text-foreground">
                {`${a.authorName?.split(' ')[0] ?? 'A equipe'} registrou sua avaliação`}
              </Text>
              <Text className="text-[13px] text-muted-foreground">
                {`${assessmentDay(a.takenOn)} · confira e confirme para guardar`}
              </Text>
            </View>
          </PageLink>
        ))}

        {list.isLoading ? <LoadingState label="Carregando as avaliações…" /> : null}
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : null}
        {list.data && items.length === 0 ? (
          <EmptyState
            title="Nenhuma avaliação ainda"
            description="Registre peso, medidas, dobras, bioimpedância ou testes. Tudo é opcional, e só você vê, a não ser que compartilhe Corpo com uma comunidade."
            action={<Button onPress={() => go('/progress/assessments/new')}>Nova avaliação</Button>}
          />
        ) : null}

        {items.length > 0 ? (
          <Button
            variant="outline"
            size="xl"
            disabled={items.length < 2}
            onPress={() => go('/progress/assessments/compare')}
          >
            <Icon name="layers" size={16} color={colors.foreground} />
            <Text className="font-sans-bold text-[15px] text-foreground">Comparar duas datas</Text>
          </Button>
        ) : null}

        {items.length > 0 ? (
          <View className="relative pl-[22px]">
            <View className="absolute bottom-5 left-[6px] top-2.5 w-0.5 rounded-full bg-border" />
            {items.map((a, i) => (
              <View key={a.id} className="relative gap-2 pb-[18px]">
                <View
                  className={cn(
                    'absolute -left-[20px] top-1.5 h-3 w-3 rounded-full',
                    i === 0 ? 'bg-primary' : 'bg-border-strong',
                  )}
                  style={{ borderWidth: 3, borderColor: colors.background }}
                />
                <View className="flex-row flex-wrap items-center justify-between gap-1">
                  <Text className="font-sans-bold text-[15px] text-foreground">
                    {assessmentDay(a.takenOn)}
                  </Text>
                  <Text className="text-[13px] text-muted-foreground">{authorLine(a)}</Text>
                </View>
                <PageLink
                  accessibilityLabel={`Avaliação de ${assessmentDay(a.takenOn)}`}
                  onPress={() => go(`/progress/assessments/${a.id}`)}
                  className={`flex-row flex-wrap justify-between gap-3 ${surface.card} px-4 py-3.5 active:opacity-80`}
                >
                  {assessmentHighlights(a).map((h) => (
                    <View key={h.key} className="gap-1">
                      <Text className="font-display text-[22px] leading-[28px] text-foreground">
                        {h.value}
                      </Text>
                      <Text className="text-[13px] text-muted-foreground">{h.label}</Text>
                    </View>
                  ))}
                </PageLink>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
