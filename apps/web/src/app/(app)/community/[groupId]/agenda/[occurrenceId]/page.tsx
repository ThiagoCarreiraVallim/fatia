'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays } from 'lucide-react';
import {
  INTEREST_DISCLAIMER,
  buildIcs,
  communityAgendaApi,
  deviceTimeHint,
  icsFileName,
  mapHref,
  occurrenceWhenLabel,
  registerState,
  shortDateLabel,
  type AgendaOccurrenceDetail,
} from '@fatia/api-client';
import {
  EventCover,
  GoingSummary,
  InterestSheet,
  VouButton,
  agendaError,
  useInterest,
} from '@/components/agenda/agenda-ui';
import { communityKeys } from '@/components/community/query-keys';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

function downloadIcs(o: AgendaOccurrenceDetail) {
  const link = `${window.location.origin}/community/${o.groupId}/agenda/${o.id}`;
  const blob = new Blob([buildIcs(o, link)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = icsFileName(o);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** "dom, 22 nov" da nova data, no fuso da comunidade. */
function rescheduledLabel(iso: string, tz: string): string {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, dateStyle: 'short' }).format(
    new Date(iso),
  );
  return shortDateLabel(ymd);
}

/**
 * O detalhe de uma aula ou evento (Cm-24 a Cm-24g, #397): a capa, o tipo, o
 * nome, quando, onde (com o mapa só quando há local), quem conduz, a descrição,
 * "N vão" (só com 5 ou mais), "Reservar no app da academia" (abre fora), "Vou"
 * e "Adicionar ao calendário". Cancelado mostra o motivo e a nova data e
 * desliga o "Vou". Depois do fim, "Você foi?" e "Registrar a aula".
 */
export default function AgendaOccurrencePage() {
  const { groupId, occurrenceId: raw } = useParams<{ groupId: string; occurrenceId: string }>();
  const occurrenceId = decodeURIComponent(raw);
  const qc = useQueryClient();
  const { toggle, sheet, closeSheet } = useInterest(groupId);
  const q = useQuery({
    queryKey: communityKeys.agendaOccurrence(groupId, occurrenceId),
    queryFn: () => communityAgendaApi.detail(groupId, occurrenceId),
  });
  const register = useMutation({
    mutationFn: () => communityAgendaApi.registerSession(groupId, occurrenceId),
    onSuccess: (r) => {
      qc.setQueryData<AgendaOccurrenceDetail>(
        communityKeys.agendaOccurrence(groupId, occurrenceId),
        (old) => (old ? { ...old, registeredSessionId: r.sessionId } : old),
      );
      void qc.invalidateQueries({ queryKey: communityKeys.agendaToday });
      void qc.invalidateQueries({ queryKey: ['workout'] });
      toast(`Aula registrada · ${r.durationMin} min`);
    },
    onError: (err) => toast(agendaError(err, 'Não deu para registrar agora.')),
  });

  if (q.isPending) return <Skeleton className="m-4 h-72 rounded-card bg-card" />;
  if (q.isError) {
    return (
      <div className="p-4">
        <EmptyState
          icon={CalendarDays}
          title="Não deu para abrir esta aula"
          description="Ela pode ter saído da agenda."
          action={
            <Button asChild variant="outline">
              <Link href={`/community/${groupId}/agenda`}>Voltar à agenda</Link>
            </Button>
          }
        />
      </div>
    );
  }
  const o = q.data;
  const tipo = o.online
    ? 'Evento online'
    : [o.kind === 'event' ? 'Evento' : 'Aula', o.modality].filter(Boolean).join(' · ');
  const hint = deviceTimeHint(o.startsAt, o.timezone);
  const estado = registerState(o);
  const local = o.location ?? o.room;
  const onde = o.online ? 'Ao vivo pelo link · abre no horário' : local;

  return (
    <div className="mx-auto max-w-xl pb-28">
      <EventCover coverUrl={o.coverUrl} online={o.online} className="h-48 sm:mt-4 sm:rounded-card">
        <Link
          href={`/community/${groupId}/agenda`}
          aria-label="Voltar à agenda"
          className="absolute left-4 top-4 inline-flex size-11 items-center justify-center rounded-[14px] bg-black/35 text-white"
        >
          <Icon name="chevL" size={20} />
        </Link>
      </EventCover>

      <div className="space-y-4 p-4">
        {o.canceled && (
          <section
            role="status"
            className="flex items-start gap-3 rounded-card bg-[hsl(var(--danger)/0.1)] px-4 py-3.5 shadow-[inset_0_0_0_1px_hsl(var(--danger)/0.4)]"
          >
            <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--danger)/0.16)] text-danger">
              <Icon name="x" size={16} />
            </span>
            <span>
              <span className="block font-semibold">
                {o.kind === 'class' ? 'Cancelada' : 'Cancelado'}
              </span>
              <span className="block text-sm text-muted-foreground">
                {[
                  o.canceledReason,
                  o.rescheduledTo
                    ? `Remarcado para ${rescheduledLabel(o.rescheduledTo, o.timezone)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join('. ')}
              </span>
            </span>
          </section>
        )}

        <header className="space-y-1">
          <p className="text-eb uppercase tracking-wide text-brand">{tipo}</p>
          <h1
            className={cn(
              'font-display text-h1 font-bold leading-tight',
              o.canceled && 'text-faint line-through',
            )}
          >
            {o.title}
          </h1>
        </header>

        <div className="space-y-2.5 text-[15px]">
          <p className="flex items-start gap-3">
            <Icon name="cal" size={18} className="mt-0.5 text-muted-foreground" />
            <span>
              {occurrenceWhenLabel(o)}
              {estado === 'can_register' || estado === 'registered' ? ' · já passou' : ''}
              {o.edited ? ' · horário mudou' : ''}
              {hint && <span className="block text-xs text-faint">{hint}</span>}
            </span>
          </p>
          {onde && (
            <p className="flex items-start gap-3">
              <Icon
                name={o.online ? 'link' : 'pin'}
                size={18}
                className="mt-0.5 text-muted-foreground"
              />
              <span>
                {onde}
                {!o.online && ` · ${o.groupName}`}
              </span>
            </p>
          )}
          {o.hostName && (
            <p className="flex items-center gap-3">
              <span className="inline-flex size-[22px] items-center justify-center rounded-full bg-[hsl(var(--protein)/0.25)] text-[9px] font-bold text-protein">
                {initials(o.hostName)}
              </span>
              <span>com {o.hostName}</span>
            </p>
          )}
        </div>

        {!o.online && o.location && (
          <a
            href={mapHref(o.location)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ver ${o.location} no mapa`}
            className="flex h-28 items-center justify-center rounded-card bg-[repeating-linear-gradient(135deg,hsl(var(--card)),hsl(var(--card))_14px,hsl(var(--muted))_14px,hsl(var(--muted))_28px)] shadow-[inset_0_0_0_1px_hsl(var(--border))]"
          >
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-brand px-3 py-1.5 text-xs font-extrabold uppercase text-brand-foreground">
              <Icon name="pin" size={14} /> {o.location}
            </span>
          </a>
        )}

        {o.description && (
          <p className="whitespace-pre-line text-[15px] text-muted-foreground">{o.description}</p>
        )}

        {o.online && o.onlineUrl && !o.canceled && (
          <a
            href={o.onlineUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary-text underline"
          >
            Entrar no evento online
          </a>
        )}

        <GoingSummary going={o.going} interested={o.interested} />

        {estado === 'can_register' && (
          <section className="space-y-3 rounded-card bg-card p-4 shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]">
            <p className="font-semibold">{o.interested ? 'Você marcou Vou. Foi?' : 'Você foi?'}</p>
            <p className="text-sm text-muted-foreground">
              Registramos como treino: {o.title} · {o.durationMin} min · aula em grupo.
            </p>
            <Button
              className="h-[52px] w-full"
              disabled={register.isPending}
              onClick={() => register.mutate()}
            >
              Registrar a aula · {o.durationMin} min
            </Button>
          </section>
        )}
        {estado === 'registered' && (
          <div className="flex items-center gap-3 rounded-card bg-primary-soft px-4 py-3.5">
            <Icon name="check" size={18} className="text-primary-text" />
            <span className="flex-1 text-sm font-semibold">
              Aula registrada · {o.durationMin} min
            </span>
            <Link
              href={`/workout/history/${o.registeredSessionId}`}
              className="text-sm font-bold text-primary-text"
            >
              Ver
            </Link>
          </div>
        )}

        {o.bookingUrl && !o.canceled && estado === 'before' && (
          <a
            href={o.bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-16 items-center gap-3 rounded-card bg-card px-4 hover:bg-accent/40"
          >
            <Icon name="link" size={18} className="text-muted-foreground" />
            <span>
              <span className="block font-semibold">Reservar no app da academia</span>
              <span className="block text-xs text-muted-foreground">abre fora do Fatia</span>
            </span>
          </a>
        )}

        {!o.canceled && estado === 'before' && (
          <div className="flex gap-2">
            <VouButton
              size="lg"
              occurrence={o}
              pending={toggle.isPending}
              onToggle={(on) => toggle.mutate({ id: o.id, on })}
            />
            <Button
              variant="outline"
              className="h-[52px] flex-1 gap-2 rounded-field text-[15px]"
              onClick={() => downloadIcs(o)}
            >
              <Icon name="cal" size={16} /> Adicionar ao calendário
            </Button>
          </div>
        )}
        {!o.canceled && <p className="text-xs text-faint">{INTEREST_DISCLAIMER}</p>}
      </div>

      <InterestSheet
        key={sheet ? 'aberta' : 'fechada'}
        groupId={groupId}
        groupName={o.groupName}
        preferences={sheet}
        onClose={closeSheet}
      />
    </div>
  );
}
