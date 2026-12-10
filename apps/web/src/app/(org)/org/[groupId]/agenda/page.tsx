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
  formatHourShort,
  formatMinute,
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
import { TodayAgenda } from '@/components/org/agenda/today-agenda';
import {
  ClassOccurrencePanel,
  EventOccurrencePanel,
} from '@/components/org/agenda/occurrence-panel';
import { PanelActions } from '@/components/org/panel-actions';
import { useOrgGroup } from '@/components/org/org-shell';
import { headerButtonClass } from '@/components/layout/tab-header';
import { useOptionalSidePanel, type SidePanelContent } from '@/components/org/side-panel';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type Mode = 'month' | 'week';

/** A régua da semana (Pn-39b): das 6h às 22h, a não ser que haja aula fora disso. */
const HOUR_PX = 38;

function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** "seg 10" a partir da data. */
function weekdayOf(ymd: string): string {
  return WEEKDAYS[(new Date(`${ymd}T12:00:00Z`).getUTCDay() + 6) % 7]!.short;
}

/** O minuto de agora no fuso da comunidade, para a linha do "agora" na semana. */
function nowMinute(tz: string): number {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** Colunas lado a lado para aulas que se sobrepõem no mesmo dia. */
function lanes(list: ManageOccurrence[]): Map<string, { lane: number; of: number }> {
  const out = new Map<string, { lane: number; of: number }>();
  const sorted = [...list].sort((a, b) => a.startMinute - b.startMinute);
  let grupo: ManageOccurrence[] = [];
  let fimGrupo = -1;
  const fechar = () => {
    const fins: number[] = [];
    for (const o of grupo) {
      let lane = fins.findIndex((f) => f <= o.startMinute);
      if (lane < 0) lane = fins.length;
      fins[lane] = o.startMinute + o.durationMin;
      out.set(o.id, { lane, of: 0 });
    }
    for (const o of grupo) out.get(o.id)!.of = fins.length;
    grupo = [];
  };
  for (const o of sorted) {
    if (o.startMinute >= fimGrupo && grupo.length) fechar();
    grupo.push(o);
    fimGrupo = Math.max(fimGrupo, o.startMinute + o.durationMin);
  }
  if (grupo.length) fechar();
  return out;
}

/** A cor de cada coisa no calendário (a legenda da Pn-39). */
function blockClass(o: ManageOccurrence): string {
  if (o.status === 'DRAFT') {
    return 'bg-transparent text-brand shadow-[inset_0_0_0_1.5px_hsl(var(--brand))]';
  }
  if (o.canceled) {
    return 'bg-[repeating-linear-gradient(135deg,hsl(var(--danger)/0.12),hsl(var(--danger)/0.12)_6px,transparent_6px,transparent_12px)] text-muted-foreground shadow-[inset_3px_0_0_hsl(var(--danger))]';
  }
  return o.kind === 'event'
    ? 'bg-brand-soft text-foreground shadow-[inset_3px_0_0_hsl(var(--brand))]'
    : 'bg-surface-3 text-foreground shadow-[inset_3px_0_0_hsl(var(--faint-foreground,var(--border)))]';
}

/**
 * A agenda da comunidade no painel (Pn-39, 39b, 39c, 39d e 39e, #397). O mês
 * resume as aulas fixas por dia ("2 aulas fixas", "1 cancelada hoje") e mostra
 * os eventos pelo nome; a semana é a régua por hora, com "N vão" (ou "menos de
 * 5") em cada aula. A ocorrência abre no painel lateral. A equipe vê só a
 * contagem de "Vou", e só com 5 ou mais.
 */
export default function OrgAgendaPage() {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const panel = useOptionalSidePanel();
  const painelAberto = Boolean(panel?.content);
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
  const changed = () => {
    void qc.invalidateQueries({ queryKey: [...orgKeys.all(g.id), 'agenda'] });
    void qc.invalidateQueries({ queryKey: ['community', 'agenda', g.id] });
    close();
  };
  const openForm = (editing?: Parameters<typeof AgendaForm>[0]['editing']) =>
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
          onCancel={close}
        />
      ),
    });
  const openOccurrence = (o: ManageOccurrence, data: AgendaManageView) => {
    const klass = data.classes.find((x) => x.id === o.sourceId) ?? null;
    const event = data.events.find((x) => x.id === o.sourceId) ?? null;
    show({
      title:
        o.kind === 'class'
          ? `${o.title} · ${weekdayOf(o.date)} ${Number(o.date.slice(8))}`
          : 'Evento',
      subtitle: o.kind === 'class' ? 'aula fixa' : undefined,
      body:
        o.kind === 'class' ? (
          <ClassOccurrencePanel
            key={o.id}
            groupId={g.id}
            occurrence={o}
            klass={klass}
            onChanged={changed}
            onClose={close}
            onEditAll={() => klass && openForm({ kind: 'class', value: klass })}
          />
        ) : (
          <EventOccurrencePanel
            key={o.id}
            groupId={g.id}
            occurrence={o}
            event={event}
            onChanged={changed}
            onClose={close}
            onEdit={() => event && openForm({ kind: 'event', value: event })}
          />
        ),
    });
  };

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
  const abrirSemana = (d: string) => {
    setWeekDay(d);
    setMode('week');
  };
  const titulo =
    mode === 'month'
      ? monthLabel(month)
      : `${Number(semana[0]!.slice(8))} – ${Number(semana[6]!.slice(8))} ${
          ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][
            Number(semana[6]!.slice(5, 7)) - 1
          ]
        }`;

  // A régua: 6h às 22h, esticada se houver aula antes ou depois.
  const naSemana = mode === 'week' ? (q.data?.occurrences ?? []) : [];
  const h0 = Math.min(6, ...naSemana.map((o) => Math.floor(o.startMinute / 60)));
  const h1 = Math.max(22, ...naSemana.map((o) => Math.ceil((o.startMinute + o.durationMin) / 60)));
  const horas = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);
  const agoraMin = nowMinute(g.timezone);

  return (
    <div className="space-y-4">
      {/* No celular, a lista de hoje (Pn-M5); mês e semana ficam do tablet para cima. */}
      <div className="md:hidden">
        <TodayAgenda group={g} onNew={() => openForm()} />
      </div>
      <div className="hidden flex-wrap items-start justify-between gap-3 md:flex">
        <div className="space-y-1">
          <h1 className="font-display text-h3 font-bold">Agenda da comunidade</h1>
          <p className="text-sm text-muted-foreground">
            Para informar e engajar. “Vou” é só interesse: sem vaga, lista de espera ou presença.
          </p>
        </div>
        <PanelActions
          mobile={
            <button
              type="button"
              aria-label="Nova aula"
              className={headerButtonClass('lime')}
              onClick={() => openForm()}
            >
              <Plus size={20} aria-hidden />
            </button>
          }
        >
          {/* Com o painel lateral aberto, só a ação principal fica (Pn-39, `.hx`). */}
          {!painelAberto && (
            <Button asChild variant="outline" size="bar">
              <Link href={agendaHref(g.id)}>
                <Eye aria-hidden /> Ver como membro
              </Link>
            </Button>
          )}
          <Button size="bar" onClick={() => openForm()}>
            <Plus aria-hidden /> Aula ou evento
          </Button>
        </PanelActions>
      </div>

      <div className="hidden flex-wrap items-center gap-2 md:flex">
        <Segmented<Mode>
          label="Visão"
          value={mode}
          onChange={setMode}
          className="w-44"
          options={[
            { value: 'month', label: 'Mês' },
            { value: 'week', label: 'Semana' },
          ]}
        />
        <Button variant="outline" size="sm" aria-label="Anterior" onClick={anterior}>
          <ChevronLeft size={16} />
        </Button>
        <Button variant="outline" size="sm" aria-label="Próximo" onClick={proximo}>
          <ChevronRight size={16} />
        </Button>
        <h2 className="text-base font-semibold first-letter:uppercase">{titulo}</h2>
        <Button variant="ghost" size="sm" onClick={voltarHoje}>
          Hoje
        </Button>
        <div className="ml-auto hidden flex-wrap items-center gap-3 text-xs text-muted-foreground lg:flex">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-3 w-1.5 rounded-sm bg-surface-3 shadow-[inset_2px_0_0_hsl(var(--faint-foreground,var(--border)))]"
            />
            aulas fixas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-1.5 rounded-sm bg-brand" /> eventos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-3 rounded-[4px] shadow-[inset_0_0_0_1.5px_hsl(var(--brand))]"
            />
            rascunho
          </span>
        </div>
        {!g.hiddenSections?.includes('AGENDA') && (
          <span className="inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-xs shadow-[inset_0_0_0_1px_hsl(var(--border))]">
            <span aria-hidden className="size-1.5 rounded-full bg-primary" /> publicada na aba
            Agenda
          </span>
        )}
      </div>

      <div className={cn('flex gap-4', inline && 'flex-col lg:flex-row')}>
        <div className="hidden min-w-0 flex-1 md:block">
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
              <div className="grid min-w-[720px] grid-cols-7 gap-2">
                {WEEKDAYS.map((d) => (
                  <div
                    key={d.iso}
                    className="pb-1 text-center text-xs font-semibold uppercase text-faint"
                  >
                    {d.short}
                  </div>
                ))}
                {grid.flat().map((d) => {
                  const fora = d.slice(0, 7) !== month;
                  const lista = porDia.get(d) ?? [];
                  const aulas = lista.filter((o) => o.kind === 'class' && o.status !== 'DRAFT');
                  const ativas = aulas.filter((o) => !o.canceled);
                  const canceladas = aulas.filter((o) => o.canceled);
                  const avulsas = lista.filter((o) => o.kind === 'event' || o.status === 'DRAFT');
                  return (
                    <div
                      key={d}
                      className={cn(
                        'min-h-[104px] space-y-1 rounded-[14px] bg-card p-2',
                        fora && 'opacity-45',
                        d === hoje && 'shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
                      )}
                    >
                      <p
                        className={cn(
                          'inline-flex h-6 min-w-6 items-center justify-center rounded-[8px] px-1 text-xs font-semibold',
                          d === hoje
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground',
                        )}
                      >
                        {Number(d.slice(8))}
                      </p>
                      {avulsas.slice(0, 3).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          aria-label={`${o.title} ${formatMinute(o.startMinute)}${o.status === 'DRAFT' ? ', rascunho' : ''}${o.canceled ? ', cancelada' : ''}`}
                          onClick={() => openOccurrence(o, q.data)}
                          className={cn(
                            'block w-full truncate rounded-[8px] px-1.5 py-1 text-left text-[11px] leading-tight',
                            blockClass(o),
                            o.canceled && 'line-through',
                          )}
                        >
                          <span className="font-semibold text-brand">
                            {formatHourShort(o.startMinute)}
                          </span>{' '}
                          {o.title}
                        </button>
                      ))}
                      {ativas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => abrirSemana(d)}
                          className="flex w-full items-center gap-1.5 px-0.5 text-left text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          <span aria-hidden className="size-1.5 rounded-full bg-faint" />
                          {ativas.length === 1 ? '1 aula fixa' : `${ativas.length} aulas fixas`}
                        </button>
                      )}
                      {canceladas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => abrirSemana(d)}
                          className="block px-0.5 text-left text-[11px] font-semibold text-danger"
                        >
                          {canceladas.length === 1
                            ? '1 cancelada'
                            : `${canceladas.length} canceladas`}
                          {d === hoje ? ' hoje' : ''}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-card bg-card p-3">
              <div className="min-w-[760px]">
                <div className="grid grid-cols-[44px_repeat(7,1fr)] pb-2">
                  <span />
                  {semana.map((d) => (
                    <p key={d} className="px-2 text-xs font-semibold uppercase text-faint">
                      {weekdayOf(d)}{' '}
                      <span
                        className={cn(
                          'font-display text-base',
                          d === hoje ? 'text-primary-text' : 'text-foreground',
                        )}
                      >
                        {Number(d.slice(8))}
                      </span>
                    </p>
                  ))}
                </div>
                <div className="relative grid grid-cols-[44px_repeat(7,1fr)]">
                  <div>
                    {horas.map((h) => (
                      <p
                        key={h}
                        style={{ height: HOUR_PX }}
                        className="-translate-y-2 text-[11px] text-faint"
                      >
                        {h % 2 === 0 ? `${String(h).padStart(2, '0')}h` : ''}
                      </p>
                    ))}
                  </div>
                  {semana.map((d) => {
                    const lista = porDia.get(d) ?? [];
                    const pos = lanes(lista);
                    return (
                      <section
                        key={d}
                        aria-label={d}
                        className={cn(
                          'relative border-l border-border',
                          d === hoje && 'bg-[hsl(var(--primary)/0.06)]',
                        )}
                        style={{ height: HOUR_PX * horas.length }}
                      >
                        {horas.map((h, i) => (
                          <span
                            key={h}
                            aria-hidden
                            className="absolute inset-x-0 border-t border-border/60"
                            style={{ top: i * HOUR_PX }}
                          />
                        ))}
                        {d === hoje && agoraMin >= h0 * 60 && agoraMin <= h1 * 60 && (
                          <span
                            aria-hidden
                            className="absolute inset-x-0 z-10 h-0.5 bg-primary"
                            style={{ top: ((agoraMin - h0 * 60) / 60) * HOUR_PX }}
                          />
                        )}
                        {lista.map((o) => {
                          const p = pos.get(o.id) ?? { lane: 0, of: 1 };
                          return (
                            <button
                              key={o.id}
                              type="button"
                              aria-label={`${o.title} ${formatMinute(o.startMinute)}${o.status === 'DRAFT' ? ', rascunho' : ''}${o.canceled ? ', cancelada' : ''}`}
                              onClick={() => openOccurrence(o, q.data)}
                              className={cn(
                                'absolute overflow-hidden rounded-[8px] px-1.5 py-1 text-left text-[11px] leading-tight hover:brightness-110',
                                blockClass(o),
                              )}
                              style={{
                                top: ((o.startMinute - h0 * 60) / 60) * HOUR_PX + 1,
                                height: Math.max(34, (o.durationMin / 60) * HOUR_PX - 2),
                                left: `calc(${(p.lane / p.of) * 100}% + 3px)`,
                                width: `calc(${100 / p.of}% - 6px)`,
                              }}
                            >
                              <span
                                className={cn(
                                  'block truncate font-semibold',
                                  o.canceled && 'line-through',
                                )}
                              >
                                {o.title}
                              </span>
                              <span className="block truncate opacity-75">
                                {o.canceled
                                  ? `cancelada${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
                                  : [
                                      formatMinute(o.startMinute),
                                      o.hostName,
                                      o.status === 'DRAFT' ? 'rascunho' : teamGoingLabel(o.going),
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                              </span>
                            </button>
                          );
                        })}
                      </section>
                    );
                  })}
                </div>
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
