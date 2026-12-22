'use client';

import { surface } from '@fatia/design';
import { useMemo } from 'react';
import { replaceSelection } from '@/components/community/replace-selection';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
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
  todayIn,
} from '@fatia/api-client';
import {
  InterestSheet,
  OccurrenceRow,
  UpcomingEventCard,
  useInterest,
} from '@/components/agenda/agenda-ui';
import { CommunityTabs } from '@/components/community/community-tabs';
import { communityKeys } from '@/components/community/query-keys';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DayStrip } from '@/components/ui/day-strip';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/**
 * A aba Agenda da comunidade (Cm-23, #397): o dia escolhido na faixa de 7 dias,
 * o filtro por modalidade, as aulas com "Vou" (ou riscadas, com o motivo) e os
 * próximos eventos. Horário no fuso da comunidade; o do aparelho vem embaixo
 * quando difere. Os vazios: sem agenda (Cm-23b), dia sem aula (Cm-23c) e filtro
 * sem resultado (Cm-23d).
 */
export default function CommunityAgendaPage() {
  const { groupId } = useParams<{ groupId: string }>();

  const params = useSearchParams();
  const rawDate = params.get('date');
  const rawModality = params.get('modality');
  const { toggle, sheet, closeSheet } = useInterest(groupId);

  // O primeiro pedido descobre o fuso; os 7 dias saem de hoje lá.
  const agenda = useQuery({
    queryKey: communityKeys.agendaRange(groupId, 'week'),
    queryFn: () => communityAgendaApi.list(groupId),
  });
  const tz = agenda.data?.timezone ?? 'America/Sao_Paulo';
  const from = agenda.data?.from ?? todayIn(tz);
  const days = useMemo(() => dayStrip(from), [from]);

  if (agenda.isPending) {
    return (
      <div className="space-y-4 p-4">
        <CommunityTabs groupId={groupId} currentSearch={params.toString()} />
        <Skeleton className="h-16 rounded-field bg-card" />
        <Skeleton className={`h-40 ${surface.card}`} />
      </div>
    );
  }
  if (agenda.isError && !agenda.data) {
    return (
      <div className="space-y-4 p-4">
        <CommunityTabs groupId={groupId} currentSearch={params.toString()} />
        <EmptyState
          icon={CalendarDays}
          title="Não deu para abrir a agenda"
          description="Confira a conexão e tente de novo."
          action={
            <Button variant="outline" onClick={() => void agenda.refetch()}>
              Tentar de novo
            </Button>
          }
        />
      </div>
    );
  }
  const view = agenda.data;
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
    <div className="space-y-5 p-4 pb-28">
      <CommunityTabs groupId={groupId} currentSearch={params.toString()} />
      {agenda.isError && (
        <p
          role="status"
          className="rounded-2xl bg-surface-3 px-4 py-3 text-sm text-muted-foreground"
        >
          Sem conexão agora. A agenda abaixo pode ter mudado.
        </p>
      )}

      {view.hasAgenda && (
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
            onSelect={(index) => replaceSelection('date', days[index]!.date)}
          />
          {filters.length > 1 && (
            <div
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
              role="group"
              aria-label="Modalidade"
            >
              {['Todas', ...filters].map((m) => {
                const on = modality === m || (m === 'Todas' && modality === null);
                return (
                  <Chip
                    key={m}
                    selected={on}
                    onClick={() => replaceSelection('modality', m === 'Todas' ? null : m)}
                    className={cn(
                      'min-h-11 rounded-[14px] px-4 text-[15px]',
                      on
                        ? 'bg-brand-soft text-brand shadow-[inset_0_0_0_1.5px_hsl(var(--brand))]'
                        : 'bg-card text-muted-foreground',
                    )}
                  >
                    {m}
                  </Chip>
                );
              })}
            </div>
          )}
        </>
      )}

      <section aria-labelledby="agenda-dia" className="space-y-2.5">
        {view.hasAgenda && (
          <h2 id="agenda-dia" className="px-1 text-eb uppercase text-muted-foreground">
            {days[day]!.isToday ? 'Hoje' : longDateLabel(date)}
          </h2>
        )}
        {empty ? (
          <EmptyState icon={CalendarDays} title={empty.title} description={empty.description} />
        ) : (
          <ul className={`${surface.card} px-4`}>
            {filtered.map((o, i) => (
              <OccurrenceRow
                key={o.id}
                first={i === 0}
                groupId={groupId}
                occurrence={o}
                tone={modalityTone(view.modalities, o.modality)}
                timezone={view.timezone}
                pending={toggle.isPending && toggle.variables?.id === o.id}
                onToggle={(on) => toggle.mutate({ id: o.id, on })}
              />
            ))}
          </ul>
        )}
      </section>

      {view.upcomingEvents.length > 0 && (
        <section aria-labelledby="agenda-eventos" className="space-y-2.5">
          <h2 id="agenda-eventos" className="px-1 text-eb uppercase text-muted-foreground">
            Próximos eventos
          </h2>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {view.upcomingEvents.map((e) => (
              <UpcomingEventCard key={e.id} groupId={groupId} event={e} />
            ))}
          </div>
        </section>
      )}

      <p className="px-1 text-xs text-faint">{INTEREST_DISCLAIMER}</p>
      <InterestSheet
        key={sheet ? 'aberta' : 'fechada'}
        groupId={groupId}
        preferences={sheet}
        onClose={closeSheet}
      />
    </div>
  );
}
