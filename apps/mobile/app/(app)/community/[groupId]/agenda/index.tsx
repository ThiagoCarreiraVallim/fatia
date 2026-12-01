import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  INTEREST_DISCLAIMER,
  agendaEmptyState,
  communityAgendaApi,
  dayStrip,
  longDateLabel,
  occurrencesOn,
  offlineAgendaLabel,
  todayIn,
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
import { Chip, DayStrip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { Text } from '@/components/ui/text';

/**
 * A aba Agenda (Cm-23, #397), espelho de
 * `apps/web/src/app/(app)/community/[groupId]/agenda/page.tsx`: a faixa de 7
 * dias, o filtro por modalidade, as aulas com "Vou" ou riscadas, e os próximos
 * eventos. Sem conexão, mostra a última agenda salva com a hora (Cm-23e) e sem
 * "Vou", que só vale com a API.
 */
export default function CommunityAgendaScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const [day, setDay] = useState(0);
  const [modality, setModality] = useState<string | null>(null);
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
  const view = agenda.data ?? cache?.view ?? null;
  const offline = !agenda.data && cache !== null;
  const from = view?.from ?? todayIn(view?.timezone ?? 'America/Sao_Paulo');
  const days = useMemo(() => dayStrip(from), [from]);

  return (
    <Screen onRefresh={() => void agenda.refetch()} refreshing={agenda.isRefetching}>
      <View className="gap-4 px-5 pb-6 pt-4">
        <CommunityTabs groupId={groupId} />
        {agenda.isPending ? <LoadingState label="Carregando a agenda…" /> : null}
        {agenda.isError && !view ? (
          <ErrorState error={agenda.error} onRetry={() => void agenda.refetch()} />
        ) : null}
        {offline && cache ? (
          <View accessibilityRole="alert" className="rounded-2xl bg-surface-3 px-4 py-3">
            <Text className="text-sm text-muted-foreground">
              {offlineAgendaLabel(cache.savedAt)}
            </Text>
          </View>
        ) : null}

        {view
          ? (() => {
              const date = days[day]!.date;
              const doDia = occurrencesOn(view.occurrences, date, null);
              const filtradas = occurrencesOn(view.occurrences, date, modality);
              const vazio = agendaEmptyState(view, doDia.length, filtradas.length, date, modality);
              return (
                <>
                  {view.hasAgenda ? (
                    <>
                      <DayStrip
                        days={days.map((d) => ({
                          weekday: d.label,
                          day: d.day,
                          label: d.isToday
                            ? `Hoje, ${longDateLabel(d.date)}`
                            : longDateLabel(d.date),
                          done: view.occurrences.some((o) => o.date === d.date && o.interested),
                        }))}
                        selected={day}
                        onSelect={setDay}
                      />
                      {view.modalities.length > 1 ? (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          className="-mx-5"
                          contentContainerClassName="gap-2 px-5"
                        >
                          <Chip
                            label="Todas"
                            selected={modality === null}
                            onPress={() => setModality(null)}
                          />
                          {view.modalities.map((m) => (
                            <Chip
                              key={m}
                              label={m}
                              selected={modality === m}
                              onPress={() => setModality(m)}
                            />
                          ))}
                        </ScrollView>
                      ) : null}
                      <Text className="px-1 text-eb uppercase text-muted-foreground">
                        {days[day]!.isToday ? 'Hoje' : longDateLabel(date)}
                      </Text>
                    </>
                  ) : null}
                  {vazio ? (
                    <EmptyState title={vazio.title} description={vazio.description} />
                  ) : (
                    <View className="gap-2">
                      {filtradas.map((o) => (
                        <OccurrenceRow
                          key={o.id}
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
                      <Text className="px-1 text-eb uppercase text-muted-foreground">
                        Próximos eventos
                      </Text>
                      {view.upcomingEvents.map((e) => (
                        <UpcomingEventCard key={e.id} groupId={groupId} event={e} />
                      ))}
                    </View>
                  ) : null}
                  <Text className="px-1 text-xs text-faint">{INTEREST_DISCLAIMER}</Text>
                </>
              );
            })()
          : null}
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
