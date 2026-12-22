'use client';

import { surface } from '@fatia/design';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ApiError,
  agendaHref,
  communityAgendaApi,
  deviceTimeHint,
  goingLabel,
  occurrencePlaceLabel,
  upcomingEventLine,
  formatMinute,
  type AgendaGoing,
  type AgendaInterestResult,
  type AgendaOccurrence,
  type AgendaPreferences,
  type ModalityTone,
} from '@fatia/api-client';
import { communityKeys } from '@/components/community/query-keys';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Icon } from '@/components/ui/icon';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

/** O aviso depois do "Vou" (Cm-24c). */
export function interestToast(p: AgendaPreferences): string {
  return p.remind1h ? 'Marcado · lembramos 1 h antes' : 'Marcado';
}

export function agendaError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 409) return err.message || fallback;
  return fallback;
}

/** Iniciais para o avatar sem foto. */

/** As fotos de quem vai (só com 5+ e de quem ligou "Mostrar minha foto") e o "N vão". */
export function GoingSummary({
  going,
  interested,
  className,
}: {
  going: AgendaGoing;
  interested: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      {going.avatars.length > 0 && (
        <span className="flex -space-x-2" aria-hidden>
          {going.avatars.slice(0, 5).map((a, i) =>
            a.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${a.initials}-${i}`}
                src={a.avatarUrl}
                alt=""
                className="size-7 rounded-full object-cover ring-2 ring-background"
              />
            ) : (
              <span
                key={`${a.initials}-${i}`}
                className="inline-flex size-7 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand ring-2 ring-background"
              >
                {a.initials}
              </span>
            ),
          )}
        </span>
      )}
      <span className="text-sm font-semibold text-muted-foreground">
        {goingLabel(going, interested)}
      </span>
    </div>
  );
}

/** Atualiza a ocorrência em todas as listas e no detalhe, sem ir de novo à API. */
function patchCaches(
  qc: ReturnType<typeof useQueryClient>,
  groupId: string,
  occurrenceId: string,
  r: AgendaInterestResult,
) {
  const patch = <T extends AgendaOccurrence>(o: T): T =>
    o.id === occurrenceId ? { ...o, interested: r.interested, going: r.going } : o;
  qc.setQueriesData<{ occurrences: AgendaOccurrence[]; upcomingEvents: AgendaOccurrence[] }>(
    { queryKey: communityKeys.agenda(groupId) },
    (old) =>
      old && 'occurrences' in old
        ? {
            ...old,
            occurrences: old.occurrences.map(patch),
            upcomingEvents: old.upcomingEvents.map(patch),
          }
        : old,
  );
  qc.setQueryData<AgendaOccurrence & { preferences: AgendaPreferences }>(
    communityKeys.agendaOccurrence(groupId, occurrenceId),
    (old) => (old ? { ...patch(old), preferences: r.preferences } : old),
  );
}

/**
 * "Vou" em 1 toque: liga e desliga. A primeira vez na comunidade abre a folha
 * "Você vai!" (Cm-24b) com a foto (desligada) e o lembrete de 1 h (ligado).
 */
export function useInterest(groupId: string) {
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<AgendaPreferences | null>(null);
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) =>
      on
        ? communityAgendaApi.setInterest(groupId, id)
        : communityAgendaApi.clearInterest(groupId, id),
    onSuccess: (r, { id }) => {
      patchCaches(qc, groupId, id, r);
      void qc.invalidateQueries({ queryKey: communityKeys.agendaToday });
      if (r.showSheet) setSheet(r.preferences);
      else toast(r.interested ? interestToast(r.preferences) : 'Desmarcado.');
    },
    onError: (err) => toast(agendaError(err, 'Não deu para marcar agora. Tente de novo.')),
  });
  return { toggle, sheet, closeSheet: () => setSheet(null) };
}

/** O botão "Vou" das listas e do detalhe. */
export function InterestButton({
  occurrence,
  pending,
  onToggle,
  size = 'sm',
}: {
  occurrence: Pick<AgendaOccurrence, 'interested' | 'canceled' | 'title' | 'endsAt'>;
  pending: boolean;
  onToggle: (on: boolean) => void;
  size?: 'sm' | 'lg';
}) {
  if (occurrence.canceled) return null;
  const on = occurrence.interested;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Desmarcar Vou em ${occurrence.title}` : `Vou em ${occurrence.title}`}
      disabled={pending}
      onClick={() => onToggle(!on)}
      className={cn(
        'anim-press inline-flex shrink-0 items-center justify-center gap-1.5 rounded-chip font-bold transition-colors duration-fast disabled:opacity-60',
        size === 'lg'
          ? 'min-h-[52px] rounded-field px-6 text-[15px]'
          : 'min-h-11 min-w-[72px] px-3.5 text-sm',
        on ? 'bg-brand text-brand-foreground' : 'bg-card text-foreground hover:bg-accent/40',
      )}
    >
      <Icon name={on ? 'check' : 'plus'} size={16} />
      Vou
    </button>
  );
}

/** A folha "Você vai!" (Cm-24b): vale para os próximos "Vou" desta comunidade. */
export function InterestSheet({
  groupId,
  groupName,
  preferences,
  onClose,
}: {
  groupId: string;
  groupName?: string;
  preferences: AgendaPreferences | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [showPhoto, setShowPhoto] = useState(preferences?.showPhoto ?? false);
  const [remind1h, setRemind1h] = useState(preferences?.remind1h ?? true);
  const save = useMutation({
    mutationFn: () => communityAgendaApi.setPreferences(groupId, { showPhoto, remind1h }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: communityKeys.agenda(groupId) });
      void qc.invalidateQueries({ queryKey: communityKeys.agendaPreferences(groupId) });
      onClose();
    },
    onError: () => toast('Não deu para salvar agora. Ajuste depois em Sobre.'),
  });
  return (
    <Drawer open={preferences !== null} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="px-4 pb-8">
        <DrawerHeader className="px-0">
          <DrawerTitle>Você vai!</DrawerTitle>
          <DrawerDescription>
            Vale para os próximos eventos{groupName ? ` da ${groupName}` : ''}. Dá para mudar em
            Comunidade → Sobre.
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-2">
          <label className="flex min-h-14 items-center gap-3 rounded-[18px] bg-card px-4">
            <span className="flex-1">
              <span className="block text-sm font-semibold">Mostrar minha foto para quem vai</span>
              <span className="block text-xs text-muted-foreground">
                {showPhoto
                  ? 'Ligado: aparece quando 5 ou mais marcam Vou'
                  : 'Desligado: você entra só no número'}
              </span>
            </span>
            <Switch
              checked={showPhoto}
              onCheckedChange={setShowPhoto}
              label="Mostrar minha foto para quem vai"
            />
          </label>
          <label className="flex min-h-14 items-center gap-3 rounded-[18px] bg-card px-4">
            <span className="flex-1">
              <span className="block text-sm font-semibold">Lembrar 1 h antes</span>
              <span className="block text-xs text-muted-foreground">
                Notificação da agenda da comunidade
              </span>
            </span>
            <Switch checked={remind1h} onCheckedChange={setRemind1h} label="Lembrar 1 h antes" />
          </label>
        </div>
        <Button
          className="mt-5 h-[52px] w-full"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          Pronto
        </Button>
      </DrawerContent>
    </Drawer>
  );
}

/** "Vou" na agenda, em Sobre (#393, #397): a foto para quem vai e o lembrete de 1 h. */
export function AgendaPreferencesSection({ groupId }: { groupId: string }) {
  const qc = useQueryClient();
  const prefs = useQuery({
    queryKey: communityKeys.agendaPreferences(groupId),
    queryFn: () => communityAgendaApi.preferences(groupId),
  });
  const save = useMutation({
    mutationFn: (input: { showPhoto?: boolean; remind1h?: boolean }) =>
      communityAgendaApi.setPreferences(groupId, input),
    onSuccess: (p) => {
      qc.setQueryData(communityKeys.agendaPreferences(groupId), p);
      void qc.invalidateQueries({ queryKey: communityKeys.agenda(groupId) });
    },
    onError: () => toast('Não deu para salvar agora.'),
  });
  if (!prefs.data) return null;
  const p = prefs.data;
  return (
    <section aria-labelledby="agenda-prefs" className="space-y-2">
      <h2 id="agenda-prefs" className="eyebrow px-1">
        Agenda
      </h2>
      <div className="flex min-h-14 items-center gap-3 rounded-[18px] bg-card px-4">
        <span className="flex-1">
          <span className="block text-sm font-semibold">Mostrar minha foto para quem vai</span>
          <span className="block text-xs text-muted-foreground">
            Só aparece quando 5 ou mais pessoas marcam Vou.
          </span>
        </span>
        <Switch
          checked={p.showPhoto}
          disabled={save.isPending}
          onCheckedChange={(v) => save.mutate({ showPhoto: v })}
          label="Mostrar minha foto para quem vai"
        />
      </div>
      <div className="flex min-h-14 items-center gap-3 rounded-[18px] bg-card px-4">
        <span className="flex-1">
          <span className="block text-sm font-semibold">Lembrar 1 h antes</span>
          <span className="block text-xs text-muted-foreground">
            Das aulas e eventos em que você marcou Vou.
          </span>
        </span>
        <Switch
          checked={p.remind1h}
          disabled={save.isPending}
          onCheckedChange={(v) => save.mutate({ remind1h: v })}
          label="Lembrar 1 h antes"
        />
      </div>
    </section>
  );
}

/** A barrinha de cor da modalidade (Cm-23). */
const TONE_BAR: Record<ModalityTone, string> = {
  brand: 'bg-brand',
  water: 'bg-water',
  danger: 'bg-danger',
  steps: 'bg-steps',
  protein: 'bg-protein',
};

/**
 * Uma aula do dia (Cm-23): hora e duração, a barrinha da modalidade, nome,
 * professor e sala. À direita, "VOU" (marcado) ou "Vou" (para marcar) em 1
 * toque, ou "CANCELADA" com o motivo na linha de baixo.
 */
export function OccurrenceRow({
  groupId,
  occurrence: o,
  timezone,
  tone,
  pending,
  onToggle,
  first,
}: {
  groupId: string;
  occurrence: AgendaOccurrence;
  timezone: string;
  tone: ModalityTone;
  pending: boolean;
  onToggle: (on: boolean) => void;
  first?: boolean;
}) {
  const hint = deviceTimeHint(o.startsAt, timezone);
  const ended = new Date(o.endsAt) <= new Date();
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-3 py-3',
        !first && 'shadow-[inset_0_1px_0_hsl(var(--border))]',
        o.canceled && 'opacity-80',
      )}
    >
      <Link
        href={agendaHref(groupId, o.id)}
        className="flex min-h-11 min-w-0 flex-[1_1_13rem] flex-wrap items-stretch gap-3"
      >
        <span className="flex min-w-16 shrink-0 flex-col justify-between whitespace-nowrap tabular-nums">
          <span
            className={cn(
              'block font-display text-[17px] font-bold',
              o.canceled && 'text-faint line-through',
            )}
          >
            {formatMinute(o.startMinute)}
          </span>
          <span className="block text-xs text-faint">{o.durationMin} min</span>
        </span>
        <span aria-hidden className={cn('w-[3px] shrink-0 rounded-full', TONE_BAR[tone])} />
        <span className="min-w-0 flex-[1_1_7rem] py-0.5 [overflow-wrap:anywhere]">
          <span
            className={cn(
              'block break-words font-semibold',
              o.canceled && 'text-faint line-through',
            )}
          >
            {o.title}
          </span>
          <span className="block text-xs text-muted-foreground">
            {o.canceled
              ? `Cancelada${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
              : occurrencePlaceLabel(o) || (o.kind === 'event' ? 'Evento' : 'Aula')}
          </span>
          {hint && !o.canceled && <span className="block text-[11px] text-faint">{hint}</span>}
        </span>
      </Link>
      {o.canceled ? (
        <span className="shrink-0 rounded-pill bg-[hsl(var(--danger)/0.14)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-danger">
          Cancelada
        </span>
      ) : ended ? (
        o.interested ? (
          <span className="shrink-0 rounded-pill bg-brand-soft px-2.5 py-1 text-[11px] font-extrabold uppercase text-brand">
            Vou
          </span>
        ) : null
      ) : (
        <button
          type="button"
          aria-pressed={o.interested}
          aria-label={o.interested ? `Desmarcar Vou em ${o.title}` : `Vou em ${o.title}`}
          disabled={pending}
          onClick={() => onToggle(!o.interested)}
          className={cn(
            'anim-press min-h-11 min-w-16 shrink-0 rounded-pill px-3 text-[12px] font-extrabold uppercase tracking-wide disabled:opacity-60',
            o.interested
              ? 'bg-brand text-brand-foreground'
              : 'text-muted-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--border))] hover:text-foreground',
          )}
        >
          Vou
        </button>
      )}
    </li>
  );
}

/** A capa do evento: a foto, ou o degradê na cor da comunidade (Cm-23, Cm-24). */
export function EventCover({
  coverUrl,
  online,
  className,
  children,
}: {
  coverUrl: string | null;
  online: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={
        coverUrl
          ? undefined
          : {
              background: online
                ? 'linear-gradient(150deg,#7c3aed,#1a0c2e)'
                : 'linear-gradient(150deg,hsl(var(--brand)),#1a0c02)',
            }
      }
    >
      {coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada do storage.
        <img src={coverUrl} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      {children}
    </div>
  );
}

/** Um evento em "Próximos eventos" (Cm-23): capa, PRESENCIAL ou ONLINE, nome e quando. */
export function UpcomingEventCard({
  groupId,
  event: e,
}: {
  groupId: string;
  event: AgendaOccurrence;
}) {
  return (
    <Link
      href={agendaHref(groupId, e.id)}
      className={`block w-[248px] max-w-full shrink-0 snap-start overflow-hidden ${surface.card} hover:bg-accent/40`}
    >
      <EventCover coverUrl={null} online={e.online} className="h-20">
        <span className="absolute bottom-2.5 left-3 rounded-pill bg-black/45 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-white">
          {e.online ? 'Online' : 'Presencial'}
        </span>
        {e.interested && (
          <span className="absolute right-3 top-3 rounded-pill bg-brand px-2.5 py-1 text-[11px] font-extrabold uppercase text-brand-foreground">
            Vou
          </span>
        )}
      </EventCover>
      <span className="block px-3.5 py-3">
        <span className={cn('block break-words font-semibold', e.canceled && 'line-through')}>
          {e.title}
        </span>
        <span className="block text-xs text-muted-foreground">
          {e.canceled ? 'Cancelado' : upcomingEventLine(e)}
        </span>
      </span>
    </Link>
  );
}
