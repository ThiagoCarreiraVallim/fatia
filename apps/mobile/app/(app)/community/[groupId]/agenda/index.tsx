import { surface } from '@fatia/design';
import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { haptic } from '@/theme/haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  EVENTS_FILTER,
  INTEREST_DISCLAIMER,
  agendaEmptyState,
  agendaSelection,
  communityAgendaApi,
  dayStrip,
  longDateLabel,
  modalityTone,
  occurrencesOn,
  offlineAgendaLabel,
  todayIn,
  type AgendaView,
} from '@fatia/api-client';
import {
  InterestSheet,
  OccurrenceRow,
  UpcomingEventCard,
  agendaKeys,
  useInterest,
} from '@/components/agenda/agenda-ui';
import { readAgendaCache, writeAgendaCache } from '@/components/agenda/agenda-cache';
import { CommunityTabs } from '@/components/community/community-tabs';
import { Screen } from '@/components/layout/screen';
import { DayStrip, EmptyState, ErrorState, LoadingState, cn } from '@/components/ui';
import { Text } from '@/components/ui/text';

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/**
 * A aba Agenda (Cm-23, #397), espelho de
 * `apps/web/src/app/(app)/community/[groupId]/agenda/page.tsx`: a faixa de 7
 * dias, o filtro por modalidade, as aulas num cartão com "Vou" ou riscadas, e
 * os próximos eventos de lado. Sem conexão, mostra a última agenda salva com a
 * hora (Cm-23e) e sem "Vou", que só vale com a API.
 */
export default function CommunityAgendaScreen() {
  const {
    groupId,
    date: rawDate,
    modality: rawModality,
  } = useLocalSearchParams<{ groupId: string; date?: string; modality?: string }>();
  const router = useRouter();

  const { toggle, sheet, closeSheet } = useInterest(groupId);
  const agenda = useQuery({
    queryKey: agendaKeys.week(groupId),
    queryFn: () => communityAgendaApi.list(groupId),
  });
  useEffect(() => {
    if (agenda.data && !agenda.isError) writeAgendaCache(groupId, agenda.data);
  }, [agenda.data, agenda.isError, groupId]);
  const cache = useMemo(
    () => (agenda.isError && !agenda.data ? readAgendaCache(groupId) : null),
    [agenda.isError, agenda.data, groupId],
  );
  const view: AgendaView | null = agenda.data ?? cache?.view ?? null;
  const offline = !agenda.data && cache !== null;
  const from = view?.from ?? todayIn(view?.timezone ?? 'America/Sao_Paulo');
  const days = useMemo(() => dayStrip(from), [from]);

  const body = () => {
    if (!view) return null;
    const hasEvents = view.occurrences.some((o) => o.kind === 'event');
    const filters = [...view.modalities, ...(hasEvents ? [EVENTS_FILTER] : [])];
    const { day, modality } = agendaSelection(
      days,
      filters.length > 1 ? filters : [],
      rawDate,
      rawModality,
    );
    const date = days[day]!.date;
    const daily = occurrencesOn(view.occurrences, date, null);
    const filtered = occurrencesOn(view.occurrences, date, modality);
    const empty = agendaEmptyState(view, daily.length, filtered.length, date, modality);
    return (
      <>
        {view.hasAgenda ? (
          <>
            <DayStrip
              tone="brand"
              days={days.map((d) => ({
                weekday: WEEKDAY_SHORT[new Date(`${d.date}T12:00:00Z`).getUTCDay()]!,
                day: d.day,
                label: d.isToday ? `Hoje, ${longDateLabel(d.date)}` : longDateLabel(d.date),
                done: view.occurrences.some((o) => o.date === d.date && o.interested),
              }))}
              selected={day}
              onSelect={(index) => router.setParams({ date: days[index]!.date })}
            />
            {filters.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="-mx-5"
                contentContainerClassName="gap-2 px-5"
              >
                {['Todas', ...filters].map((m) => {
                  const on = modality === m || (m === 'Todas' && modality === null);
                  return (
                    <Pressable
                      key={m}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        if (on) return;
                        haptic('selection');
                        router.setParams({ modality: m === 'Todas' ? '' : m });
                      }}
                      className={cn(
                        'min-h-11 items-center justify-center rounded-[14px] px-4',
                        on ? 'border-[1.5px] border-brand bg-brand/15' : 'bg-card',
                      )}
                    >
                      <Text
                        className={cn(
                          'font-sans-semibold text-[14px]',
                          on ? 'text-brand' : 'text-muted-foreground',
                        )}
                      >
                        {m}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </>
        ) : null}
        {empty ? (
          <EmptyState title={empty.title} description={empty.description} />
        ) : (
          <View className={`${surface.card} px-4`}>
            {filtered.map((o, i) => (
              <OccurrenceRow
                key={o.id}
                first={i === 0}
                tone={modalityTone(view.modalities, o.modality)}
                groupId={groupId}
                occurrence={o}
                timezone={view.timezone}
                offline={offline}
                pending={toggle.isPending && toggle.variables?.id === o.id}
                onToggle={(on) => toggle.mutate({ id: o.id, on })}
              />
            ))}
          </View>
        )}
        {view.upcomingEvents.length > 0 ? (
          <View className="gap-2.5">
            <Text className="px-1 text-eb uppercase text-muted-foreground">Próximos eventos</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="-mx-5"
              contentContainerClassName="gap-3 px-5"
            >
              {view.upcomingEvents.map((e) => (
                <UpcomingEventCard key={e.id} groupId={groupId} event={e} />
              ))}
            </ScrollView>
          </View>
        ) : null}
        <Text className="px-1 text-xs text-faint">{INTEREST_DISCLAIMER}</Text>
      </>
    );
  };

  return (
    <Screen onRefresh={() => void agenda.refetch()} refreshing={agenda.isRefetching}>
      <View className="gap-4 px-5 pb-6 pt-4">
        <CommunityTabs groupId={groupId} />
        {agenda.isPending ? <LoadingState label="Carregando a agenda…" /> : null}
        {agenda.isError && !view ? (
          <ErrorState error={agenda.error} onRetry={() => void agenda.refetch()} />
        ) : null}
        {offline && cache ? (
          <View
            accessibilityRole="alert"
            className="rounded-card border border-steps/50 bg-steps/10 px-4 py-3"
          >
            <Text className="font-semibold text-foreground">Sem conexão</Text>
            <Text className="text-xs text-muted-foreground">
              {offlineAgendaLabel(cache.savedAt).replace(/^Sem conexão\. /, '')}
            </Text>
          </View>
        ) : null}
        {body()}
      </View>
      <InterestSheet
        key={sheet ? 'aberta' : 'fechada'}
        groupId={groupId}
        preferences={sheet}
        onClose={closeSheet}
      />
    </Screen>
  );
}
