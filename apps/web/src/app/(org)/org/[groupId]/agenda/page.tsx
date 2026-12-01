'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Eye, Plus } from 'lucide-react';
import {
  WEEKDAYS,
  agendaHref,
  agendaMonthGrid,
  communityAgendaAdminApi,
  formatMinute,
  longDateLabel,
  monthLabel,
  shiftMonth,
  teamGoingLabel,
  todayIn,
  weekOf,
  type AgendaManageView,
  type ManageOccurrence,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { AgendaForm } from '@/components/org/agenda/agenda-form';
import { OccurrencePanel } from '@/components/org/agenda/occurrence-panel';
import { useOrgGroup } from '@/components/org/org-shell';
import { useOptionalSidePanel, type SidePanelContent } from '@/components/org/side-panel';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type Mode = 'month' | 'week';

function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** O chip de uma ocorrência no calendário: riscada se cancelada, "rascunho" marcado. */
function OccurrenceChip({
  o,
  onOpen,
  showGoing,
}: {
  o: ManageOccurrence;
  onOpen: () => void;
  showGoing?: boolean;
}) {
  const label = `${o.title} ${formatMinute(o.startMinute)}${o.status === 'DRAFT' ? ', rascunho' : ''}${
    o.canceled ? ', cancelada' : ''
  }`;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      className={cn(
        'block w-full rounded-[8px] px-1.5 py-1 text-left text-[11px] leading-tight hover:brightness-110',
        o.status === 'DRAFT'
          ? 'bg-transparent text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))] [border-style:dashed]'
          : o.kind === 'event'
            ? 'bg-brand-soft text-brand'
            : 'bg-primary-soft text-primary-text',
        o.canceled && 'line-through opacity-70',
      )}
    >
      <span className="font-semibold">{formatMinute(o.startMinute)}</span> {o.title}
      {showGoing && !o.canceled && o.status !== 'DRAFT' && (
        <span className="block text-[10px] font-normal opacity-80">{teamGoingLabel(o.going)}</span>
      )}
    </button>
  );
}

/**
 * A agenda da comunidade no painel (Pn-39, 39b, 39c, 39d e 39e, #397): o mês
 * e a semana com aulas fixas e eventos por dia, rascunhos, "Hoje", "Aula ou
 * evento" e "Ver como membro". A ocorrência abre no painel lateral, com editar
 * esta ou todas, duplicar e cancelar (com motivo e aviso a quem marcou "Vou").
 * A equipe vê só a contagem de "Vou", e só com 5 ou mais.
 */
export default function OrgAgendaPage() {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const panel = useOptionalSidePanel();
  const [inline, setInline] = useState<SidePanelContent | null>(null);
  const hoje = todayIn(g.timezone);
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(hoje.slice(0, 7));
  const [weekDay, setWeekDay] = useState(hoje);

  const grid = agendaMonthGrid(month);
  const semana = weekOf(weekDay);
  const from = mode === 'month' ? grid[0]![0]! : semana[0]!;
  const to = mode === 'month' ? grid.at(-1)!.at(-1)! : semana[6]!;
  const q = useQuery({
    queryKey: orgKeys.agenda(g.id, from, to),
    queryFn: () => communityAgendaAdminApi.manage(g.id, { from, to }),
  });

  const close = () => {
    if (panel) panel.close();
    else setInline(null);
  };
  const show = (c: SidePanelContent) => {
    if (panel) panel.open(c);
    else setInline(c);
  };
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: [...orgKeys.all(g.id), 'agenda'] });
    void qc.invalidateQueries({ queryKey: ['community', 'agenda', g.id] });
  };
  const changed = () => {
    refresh();
    close();
  };
  const openNew = (editing?: Parameters<typeof AgendaForm>[0]['editing']) =>
    show({
      title: editing ? 'Editar' : 'Aula ou evento',
      subtitle: editing?.kind === 'class' ? 'Muda esta aula em todas as semanas' : undefined,
      body: (
        <AgendaForm
          key={editing?.value.id ?? 'novo'}
          groupId={g.id}
          today={hoje}
          editing={editing ?? null}
          onDone={changed}
        />
      ),
    });
  const openOccurrence = (o: ManageOccurrence, data: AgendaManageView) =>
    show({
      title: o.title,
      subtitle: o.kind === 'class' ? 'Aula fixa' : 'Evento',
      body: (
        <OccurrencePanel
          key={o.id}
          groupId={g.id}
          occurrence={o}
          onChanged={changed}
          onEdit={() => {
            const c = data.classes.find((x) => x.id === o.sourceId);
            const e = data.events.find((x) => x.id === o.sourceId);
            if (c) openNew({ kind: 'class', value: c });
            else if (e) openNew({ kind: 'event', value: e });
          }}
        />
      ),
    });

  const porDia = new Map<string, ManageOccurrence[]>();
  for (const o of q.data?.occurrences ?? []) porDia.set(o.date, [...(porDia.get(o.date) ?? []), o]);

  const anterior = () =>
    mode === 'month' ? setMonth(shiftMonth(month, -1)) : setWeekDay(addDays(weekDay, -7));
  const proximo = () =>
    mode === 'month' ? setMonth(shiftMonth(month, 1)) : setWeekDay(addDays(weekDay, 7));
  const voltarHoje = () => {
    setMonth(hoje.slice(0, 7));
    setWeekDay(hoje);
  };
  const titulo =
    mode === 'month'
      ? monthLabel(month)
      : `${Number(semana[0]!.slice(8))} a ${longDateLabel(semana[6]!).split(', ')[1]}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-h3 font-bold">Agenda</h1>
          <p className="text-sm text-muted-foreground">
            Aulas fixas e eventos da comunidade. Vou é só interesse: sem vaga nem presença.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="gap-1">
            <Link href={agendaHref(g.id)}>
              <Eye size={16} aria-hidden /> Ver como membro
            </Link>
          </Button>
          <Button className="gap-1" onClick={() => openNew()}>
            <Plus size={16} aria-hidden /> Aula ou evento
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={voltarHoje}>
          Hoje
        </Button>
        <Button variant="ghost" size="sm" aria-label="Anterior" onClick={anterior}>
          <ChevronLeft size={16} />
        </Button>
        <Button variant="ghost" size="sm" aria-label="Próximo" onClick={proximo}>
          <ChevronRight size={16} />
        </Button>
        <h2 className="flex-1 text-base font-semibold first-letter:uppercase">{titulo}</h2>
        <Segmented<Mode>
          label="Visão"
          value={mode}
          onChange={setMode}
          className="w-48"
          options={[
            { value: 'month', label: 'Mês' },
            { value: 'week', label: 'Semana' },
          ]}
        />
      </div>

      <div className={cn('flex gap-4', inline && 'flex-col lg:flex-row')}>
        <div className="min-w-0 flex-1">
          {q.isPending ? (
            <Skeleton className="h-96 rounded-card bg-card" />
          ) : q.isError ? (
            <EmptyState
              icon={CalendarDays}
              title="Não deu para abrir a agenda"
              description="Tente de novo em alguns instantes."
              action={
                <Button variant="outline" onClick={() => void q.refetch()}>
                  Tentar de novo
                </Button>
              }
            />
          ) : mode === 'month' ? (
            <div className="overflow-x-auto">
              <div className="grid min-w-[720px] grid-cols-7 gap-px overflow-hidden rounded-card bg-border">
                {WEEKDAYS.map((d) => (
                  <div
                    key={d.iso}
                    className="bg-card px-2 py-1.5 text-xs font-semibold uppercase text-faint"
                  >
                    {d.short}
                  </div>
                ))}
                {grid.flat().map((d) => {
                  const fora = d.slice(0, 7) !== month;
                  const lista = porDia.get(d) ?? [];
                  return (
                    <div
                      key={d}
                      className={cn(
                        'min-h-[104px] space-y-1 bg-card p-1.5',
                        fora && 'bg-surface-2 opacity-60',
                      )}
                    >
                      <p
                        className={cn(
                          'inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                          d === hoje
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground',
                        )}
                      >
                        {Number(d.slice(8))}
                      </p>
                      {lista.slice(0, 4).map((o) => (
                        <OccurrenceChip key={o.id} o={o} onOpen={() => openOccurrence(o, q.data)} />
                      ))}
                      {lista.length > 4 && (
                        <p className="px-1 text-[11px] text-faint">+{lista.length - 4}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="grid min-w-[720px] grid-cols-7 gap-2">
                {semana.map((d) => (
                  <section key={d} aria-label={longDateLabel(d)} className="space-y-1.5">
                    <p
                      className={cn(
                        'rounded-field px-2 py-1.5 text-xs font-semibold',
                        d === hoje
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card text-muted-foreground',
                      )}
                    >
                      {WEEKDAYS[(new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7]!.short}{' '}
                      {Number(d.slice(8))}
                    </p>
                    {(porDia.get(d) ?? []).map((o) => (
                      <OccurrenceChip
                        key={o.id}
                        o={o}
                        showGoing
                        onOpen={() => openOccurrence(o, q.data)}
                      />
                    ))}
                  </section>
                ))}
              </div>
            </div>
          )}
          {q.data && q.data.occurrences.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Nada neste período. Comece por uma aula fixa, como o funcional de segunda, quarta e
              sexta.
            </p>
          )}
        </div>

        {inline && (
          <aside
            aria-label={inline.title}
            className="w-full shrink-0 space-y-3 rounded-card bg-card p-4 lg:w-[400px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">{inline.title}</h2>
                {inline.subtitle && (
                  <p className="text-xs text-muted-foreground">{inline.subtitle}</p>
                )}
              </div>
              <Button variant="ghost" size="sm" onClick={close}>
                Fechar
              </Button>
            </div>
            {inline.body}
          </aside>
        )}
      </div>
    </div>
  );
}
