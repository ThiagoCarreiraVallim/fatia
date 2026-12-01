'use client';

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
  occurrenceTimeLabel,
  shortDateLabel,
  formatMinute,
  type AgendaGoing,
  type AgendaInterestResult,
  type AgendaOccurrence,
  type AgendaPreferences,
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

export function agendaError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 409) return err.message || fallback;
  return fallback;
}

/** Iniciais para o avatar sem foto. */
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
                key={`${a.name}-${i}`}
                src={a.avatarUrl}
                alt=""
                className="size-7 rounded-full object-cover ring-2 ring-background"
              />
            ) : (
              <span
                key={`${a.name}-${i}`}
                className="inline-flex size-7 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand ring-2 ring-background"
              >
                {initials(a.name)}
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
    },
    onError: (err) => toast(agendaError(err, 'Não deu para marcar agora. Tente de novo.')),
  });
  return { toggle, sheet, closeSheet: () => setSheet(null) };
}

/** O botão "Vou" das listas e do detalhe. */
export function VouButton({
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
          ? 'h-[52px] w-full rounded-field text-[15px]'
          : 'h-9 min-w-[72px] px-3.5 text-sm',
        on
          ? 'bg-primary text-primary-foreground'
          : 'bg-transparent text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--border))]',
      )}
    >
      {on && <Icon name="check" size={16} />}
      Vou
    </button>
  );
}

/** A folha "Você vai!" (Cm-24b): vale para os próximos "Vou" desta comunidade. */
export function InterestSheet({
  groupId,
  preferences,
  onClose,
}: {
  groupId: string;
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
            Vou é só interesse: não reserva vaga. Isto vale para os próximos eventos e você muda em
            Sobre.
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-2">
          <label className="flex min-h-14 items-center gap-3 rounded-[18px] bg-card px-4">
            <span className="flex-1">
              <span className="block text-sm font-semibold">Mostrar minha foto para quem vai</span>
              <span className="block text-xs text-muted-foreground">
                Só aparece quando 5 ou mais pessoas marcam Vou.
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
              <span className="block text-xs text-muted-foreground">Um aviso no celular.</span>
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

/** Uma aula do dia (Cm-23): hora e duração, nome, professor e sala, "Vou" ou "cancelada". */
export function OccurrenceRow({
  groupId,
  occurrence: o,
  timezone,
  pending,
  onToggle,
}: {
  groupId: string;
  occurrence: AgendaOccurrence;
  timezone: string;
  pending: boolean;
  onToggle: (on: boolean) => void;
}) {
  const hint = deviceTimeHint(o.startsAt, timezone);
  const passou = new Date(o.endsAt) <= new Date();
  return (
    <li className="flex items-center gap-3 rounded-card bg-card px-4 py-3">
      <Link href={agendaHref(groupId, o.id)} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="w-14 shrink-0">
          <span
            className={cn(
              'block font-display text-[17px] font-bold',
              o.canceled && 'line-through text-faint',
            )}
          >
            {formatMinute(o.startMinute)}
          </span>
          <span className="block text-xs text-faint">{o.durationMin} min</span>
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn('block truncate font-semibold', o.canceled && 'line-through text-faint')}
          >
            {o.title}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {o.canceled
              ? `Cancelada${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
              : occurrencePlaceLabel(o) || (o.kind === 'event' ? 'Evento' : 'Aula')}
          </span>
          {hint && !o.canceled && <span className="block text-[11px] text-faint">{hint}</span>}
        </span>
      </Link>
      {o.canceled ? (
        <span className="rounded-pill bg-muted px-2.5 py-1 text-[11px] font-bold uppercase text-muted-foreground">
          Cancelada
        </span>
      ) : passou ? (
        o.interested ? (
          <span className="text-xs font-semibold text-muted-foreground">Você marcou Vou</span>
        ) : null
      ) : (
        <VouButton occurrence={o} pending={pending} onToggle={onToggle} />
      )}
    </li>
  );
}

/** Um evento em "Próximos eventos" (Cm-23). */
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
      className="flex items-center gap-3 rounded-card bg-card px-4 py-3 hover:bg-accent/40"
    >
      <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-field bg-brand-soft text-brand">
        <span className="text-[10px] font-bold uppercase">
          {shortDateLabel(e.date).split(',')[0]}
        </span>
        <span className="font-display text-base font-bold leading-none">
          {Number(e.date.slice(8, 10))}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{e.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {occurrenceTimeLabel(e)}
          {e.online ? ' · Online' : e.location ? ` · ${e.location}` : ''}
        </span>
      </span>
      {e.interested && (
        <span className="rounded-pill bg-primary px-2.5 py-1 text-[11px] font-extrabold uppercase text-primary-foreground">
          Vou
        </span>
      )}
      <Icon name="chevR" size={16} className="text-faint" />
    </Link>
  );
}
