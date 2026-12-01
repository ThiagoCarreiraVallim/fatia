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
  formatMinute,
  icsFileName,
  longDateLabel,
  mapHref,
  registerState,
  type AgendaOccurrenceDetail,
} from '@fatia/api-client';
import {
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

/** Uma linha de informação do detalhe: ícone, rótulo pequeno e o texto. */
function InfoRow({
  icon,
  label,
  children,
}: {
  icon: 'cal' | 'pin' | 'user' | 'link';
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Icon name={icon} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-faint">{label}</p>
        <div className="text-sm font-semibold">{children}</div>
      </div>
    </div>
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

/**
 * O detalhe de uma aula ou evento (Cm-24 a Cm-24g, #397): tipo, nome, quando,
 * onde (mapa só com local), quem conduz, descrição, "N vão" (só com 5+), "Vou",
 * "Adicionar ao calendário" e, se a equipe cadastrou, "Reservar no app da
 * academia", que abre fora. Cancelado mostra o motivo e a nova data e desliga o
 * "Vou". Depois do fim, quem marcou "Vou" registra a aula em 1 toque.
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
  const tipo = o.modality ?? (o.kind === 'class' ? 'Aula' : 'Evento');
  const hint = deviceTimeHint(o.startsAt, o.timezone);
  const estado = registerState(o);
  const local = o.location ?? o.room;

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4 pb-28">
      <Link
        href={`/community/${groupId}/agenda`}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <Icon name="chevL" size={16} /> Agenda
      </Link>

      {o.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={o.coverUrl} alt="" className="aspect-[16/9] w-full rounded-card object-cover" />
      )}

      <header className="space-y-1">
        <p className="text-eb uppercase text-brand">{o.online ? `${tipo} · online` : tipo}</p>
        <h1
          className={`font-display text-h2 font-bold ${o.canceled ? 'line-through text-faint' : ''}`}
        >
          {o.title}
        </h1>
      </header>

      {o.canceled && (
        <section
          role="status"
          className="space-y-1 rounded-card bg-[hsl(var(--destructive)/0.12)] px-4 py-3.5"
        >
          <p className="font-bold text-destructive">
            {o.kind === 'class' ? 'Aula cancelada' : 'Evento cancelado'}
          </p>
          {o.canceledReason && <p className="text-sm">{o.canceledReason}</p>}
          {o.rescheduledTo && (
            <p className="text-sm text-muted-foreground">
              Nova data:{' '}
              {new Intl.DateTimeFormat('pt-BR', {
                timeZone: o.timezone,
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date(o.rescheduledTo))}
            </p>
          )}
        </section>
      )}

      <section className="rounded-card bg-card px-4 py-1.5">
        <InfoRow icon="cal" label="Quando">
          <span className="block first-letter:uppercase">{longDateLabel(o.date)}</span>
          <span className="block font-normal text-muted-foreground">
            {formatMinute(o.startMinute)} · {o.durationMin} min{o.edited ? ' · horário mudou' : ''}
          </span>
          {hint && <span className="block text-xs font-normal text-faint">{hint}</span>}
        </InfoRow>
        {(local || o.online) && (
          <InfoRow icon={o.online ? 'link' : 'pin'} label="Onde">
            {o.online ? (
              o.onlineUrl ? (
                <a
                  href={o.onlineUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary-text underline"
                >
                  Entrar no evento online
                </a>
              ) : (
                'Online'
              )
            ) : (
              <>
                <span className="block">{local}</span>
                {o.location && (
                  <a
                    href={mapHref(o.location)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary-text"
                  >
                    <Icon name="pin" size={14} /> Ver no mapa
                  </a>
                )}
              </>
            )}
          </InfoRow>
        )}
        {o.hostName && (
          <InfoRow icon="user" label={o.kind === 'class' ? 'Professor' : 'Quem conduz'}>
            {o.hostName}
          </InfoRow>
        )}
      </section>

      {o.description && (
        <p className="whitespace-pre-line px-1 text-sm text-muted-foreground">{o.description}</p>
      )}

      {!o.canceled && (
        <section className="space-y-3 rounded-card bg-card px-4 py-4">
          <GoingSummary going={o.going} interested={o.interested} />
          {estado === 'before' && (
            <VouButton
              size="lg"
              occurrence={o}
              pending={toggle.isPending}
              onToggle={(on) => toggle.mutate({ id: o.id, on })}
            />
          )}
          {estado === 'can_register' && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">
                {o.interested ? 'Você marcou Vou. Foi?' : 'Você foi?'}
              </p>
              <Button
                className="h-[52px] w-full"
                disabled={register.isPending}
                onClick={() => register.mutate()}
              >
                Registrar a aula · {o.durationMin} min
              </Button>
              <p className="text-xs text-faint">
                Vira um treino seu, de aula em grupo, sem séries.
              </p>
            </div>
          )}
          {estado === 'registered' && (
            <div className="flex items-center gap-3 rounded-field bg-primary-soft px-4 py-3">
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
          <p className="text-xs text-faint">{INTEREST_DISCLAIMER}</p>
        </section>
      )}

      <div className="space-y-2">
        {!o.canceled && (
          <Button variant="outline" className="h-12 w-full" onClick={() => downloadIcs(o)}>
            <Icon name="cal" size={16} /> Adicionar ao calendário
          </Button>
        )}
        {o.bookingUrl && !o.canceled && (
          <Button asChild variant="outline" className="h-12 w-full">
            <a href={o.bookingUrl} target="_blank" rel="noopener noreferrer">
              <Icon name="link" size={16} /> Reservar no app da academia
            </a>
          </Button>
        )}
        {o.bookingUrl && !o.canceled && (
          <p className="px-1 text-xs text-faint">
            A reserva é no app da academia: o Fatia não fica sabendo.
          </p>
        )}
      </div>

      <InterestSheet
        key={sheet ? 'aberta' : 'fechada'}
        groupId={groupId}
        preferences={sheet}
        onClose={closeSheet}
      />
    </div>
  );
}
