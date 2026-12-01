import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  agendaHref,
  communityAgendaApi,
  deviceTimeHint,
  formatMinute,
  goingLabel,
  occurrencePlaceLabel,
  occurrenceTimeLabel,
  shortDateLabel,
  type AgendaGoing,
  type AgendaInterestResult,
  type AgendaOccurrence,
  type AgendaPreferences,
} from '@fatia/api-client';
import {
  Button,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  Switch,
  cn,
} from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { colors } from '@/theme/colors';

/** As chaves de cache da agenda no app; o prefixo é o mesmo da web. */
export const agendaKeys = {
  all: (groupId: string) => ['community', 'agenda', groupId] as const,
  week: (groupId: string) => ['community', 'agenda', groupId, 'range', 'week'] as const,
  occurrence: (groupId: string, id: string) =>
    ['community', 'agenda', groupId, 'occurrence', id] as const,
  preferences: (groupId: string) => ['community', 'agenda', groupId, 'preferences'] as const,
  today: ['community', 'agenda-today'] as const,
};

export function agendaError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 409) return err.message || fallback;
  return fallback;
}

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

/** As fotos (só com 5+ e de quem ligou) e o "N vão" (Cm-24, Cm-24g). */
export function GoingSummary({ going, interested }: { going: AgendaGoing; interested: boolean }) {
  return (
    <View className="flex-row items-center gap-2.5">
      {going.avatars.length > 0 ? (
        <View
          className="flex-row"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {going.avatars.slice(0, 5).map((a, i) =>
            a.avatarUrl ? (
              <Image
                key={`${a.name}-${i}`}
                source={{ uri: a.avatarUrl }}
                accessibilityIgnoresInvertColors
                style={{ width: 28, height: 28, borderRadius: 14, marginLeft: i ? -8 : 0 }}
              />
            ) : (
              <View
                key={`${a.name}-${i}`}
                style={{ marginLeft: i ? -8 : 0 }}
                className="h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-brand-soft"
              >
                <Text className="text-[10px] font-bold text-brand">{initials(a.name)}</Text>
              </View>
            ),
          )}
        </View>
      ) : null}
      <Text className="text-sm font-semibold text-muted-foreground">
        {goingLabel(going, interested)}
      </Text>
    </View>
  );
}

function patchCaches(
  qc: ReturnType<typeof useQueryClient>,
  groupId: string,
  occurrenceId: string,
  r: AgendaInterestResult,
) {
  const patch = <T extends AgendaOccurrence>(o: T): T =>
    o.id === occurrenceId ? { ...o, interested: r.interested, going: r.going } : o;
  qc.setQueriesData<{ occurrences: AgendaOccurrence[]; upcomingEvents: AgendaOccurrence[] }>(
    { queryKey: agendaKeys.all(groupId) },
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
    agendaKeys.occurrence(groupId, occurrenceId),
    (old) => (old ? { ...patch(old), preferences: r.preferences } : old),
  );
}

/** "Vou" em 1 toque; a primeira vez abre a folha "Você vai!" (Cm-24b). */
export function useInterest(groupId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const [sheet, setSheet] = useState<AgendaPreferences | null>(null);
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) =>
      on
        ? communityAgendaApi.setInterest(groupId, id)
        : communityAgendaApi.clearInterest(groupId, id),
    onSuccess: (r, { id }) => {
      patchCaches(qc, groupId, id, r);
      void qc.invalidateQueries({ queryKey: agendaKeys.today });
      if (r.showSheet) setSheet(r.preferences);
    },
    onError: (err) =>
      toast.show({ message: agendaError(err, 'Não deu para marcar agora. Tente de novo.') }),
  });
  return { toggle, sheet, closeSheet: () => setSheet(null) };
}

export function VouButton({
  occurrence,
  pending,
  onToggle,
  size = 'sm',
}: {
  occurrence: Pick<AgendaOccurrence, 'interested' | 'canceled' | 'title'>;
  pending: boolean;
  onToggle: (on: boolean) => void;
  size?: 'sm' | 'lg';
}) {
  if (occurrence.canceled) return null;
  const on = occurrence.interested;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled: pending }}
      accessibilityLabel={
        on ? `Desmarcar Vou em ${occurrence.title}` : `Vou em ${occurrence.title}`
      }
      disabled={pending}
      hitSlop={6}
      onPress={() => onToggle(!on)}
      className={cn(
        'flex-row items-center justify-center gap-1.5',
        size === 'lg' ? 'h-[52px] w-full rounded-field' : 'h-9 min-w-[72px] rounded-chip px-3.5',
        on ? 'bg-primary' : 'border-[1.5px] border-border bg-transparent',
        pending && 'opacity-60',
      )}
    >
      {on ? <Icon name="check" size={16} color={colors.primaryForeground} /> : null}
      <Text
        className={cn(
          'font-bold',
          size === 'lg' ? 'text-[15px]' : 'text-sm',
          on ? 'text-primary-foreground' : 'text-foreground',
        )}
      >
        Vou
      </Text>
    </Pressable>
  );
}

/** A folha "Você vai!" (Cm-24b): foto desligada e lembrete ligado por padrão. */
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
  const toast = useToast();
  const [showPhoto, setShowPhoto] = useState(preferences?.showPhoto ?? false);
  const [remind1h, setRemind1h] = useState(preferences?.remind1h ?? true);
  const save = useMutation({
    mutationFn: () => communityAgendaApi.setPreferences(groupId, { showPhoto, remind1h }),
    onSuccess: (p) => {
      qc.setQueryData(agendaKeys.preferences(groupId), p);
      void qc.invalidateQueries({ queryKey: agendaKeys.all(groupId) });
      onClose();
    },
    onError: () => toast.show({ message: 'Não deu para salvar agora. Ajuste depois em Sobre.' }),
  });
  return (
    <Drawer open={preferences !== null} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DrawerContent className="px-5">
        <DrawerHeader>
          <DrawerTitle>Você vai!</DrawerTitle>
          <DrawerDescription>
            Vou é só interesse: não reserva vaga. Vale para os próximos eventos, e você muda em
            Sobre.
          </DrawerDescription>
        </DrawerHeader>
        <View className="gap-2">
          <View className="min-h-14 flex-row items-center gap-3 rounded-[18px] bg-card px-4 py-2">
            <View className="flex-1">
              <Text className="text-sm font-semibold">Mostrar minha foto para quem vai</Text>
              <Text className="text-xs text-muted-foreground">
                Só aparece quando 5 ou mais pessoas marcam Vou.
              </Text>
            </View>
            <Switch
              checked={showPhoto}
              onCheckedChange={setShowPhoto}
              label="Mostrar minha foto para quem vai"
            />
          </View>
          <View className="min-h-14 flex-row items-center gap-3 rounded-[18px] bg-card px-4 py-2">
            <View className="flex-1">
              <Text className="text-sm font-semibold">Lembrar 1 h antes</Text>
              <Text className="text-xs text-muted-foreground">Um aviso no celular.</Text>
            </View>
            <Switch checked={remind1h} onCheckedChange={setRemind1h} label="Lembrar 1 h antes" />
          </View>
        </View>
        <Button className="mt-5" disabled={save.isPending} onPress={() => save.mutate()}>
          Pronto
        </Button>
      </DrawerContent>
    </Drawer>
  );
}

/** Uma aula do dia (Cm-23). */
export function OccurrenceRow({
  groupId,
  occurrence: o,
  timezone,
  pending,
  onToggle,
  offline,
}: {
  groupId: string;
  occurrence: AgendaOccurrence;
  timezone: string;
  pending: boolean;
  onToggle: (on: boolean) => void;
  offline?: boolean;
}) {
  const router = useRouter();
  const hint = deviceTimeHint(o.startsAt, timezone);
  const passou = new Date(o.endsAt) <= new Date();
  return (
    <View className="flex-row items-center gap-3 rounded-card bg-card px-4 py-3">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${o.title}, ${formatMinute(o.startMinute)}, ${o.durationMin} minutos${
          o.canceled ? ', cancelada' : ''
        }`}
        onPress={() => router.push(agendaHref(groupId, o.id) as Href)}
        className="min-w-0 flex-1 flex-row items-center gap-3"
      >
        <View className="w-14">
          <Text
            className={cn(
              'font-display text-[17px]',
              o.canceled ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {formatMinute(o.startMinute)}
          </Text>
          <Text className="text-xs text-faint">{o.durationMin} min</Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={1}
            className={cn(
              'font-semibold',
              o.canceled ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {o.title}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {o.canceled
              ? `Cancelada${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
              : occurrencePlaceLabel(o) || (o.kind === 'event' ? 'Evento' : 'Aula')}
          </Text>
          {hint && !o.canceled ? <Text className="text-[11px] text-faint">{hint}</Text> : null}
        </View>
      </Pressable>
      {o.canceled ? (
        <View className="rounded-pill bg-muted px-2.5 py-1">
          <Text className="text-[11px] font-bold uppercase text-muted-foreground">Cancelada</Text>
        </View>
      ) : passou ? (
        o.interested ? (
          <Text className="text-xs font-semibold text-muted-foreground">Você marcou Vou</Text>
        ) : null
      ) : offline ? null : (
        <VouButton occurrence={o} pending={pending} onToggle={onToggle} />
      )}
    </View>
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
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${e.title}, ${shortDateLabel(e.date)}, ${formatMinute(e.startMinute)}`}
      onPress={() => router.push(agendaHref(groupId, e.id) as Href)}
      className="flex-row items-center gap-3 rounded-card bg-card px-4 py-3"
    >
      <View className="h-11 w-11 items-center justify-center rounded-field bg-brand-soft">
        <Text className="text-[10px] font-bold uppercase text-brand">
          {shortDateLabel(e.date).split(',')[0]}
        </Text>
        <Text className="font-display text-base text-brand">{Number(e.date.slice(8, 10))}</Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="font-semibold text-foreground">
          {e.title}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {occurrenceTimeLabel(e)}
          {e.online ? ' · Online' : e.location ? ` · ${e.location}` : ''}
        </Text>
      </View>
      {e.interested ? (
        <View className="rounded-pill bg-primary px-2.5 py-1">
          <Text className="text-[11px] font-extrabold uppercase text-primary-foreground">Vou</Text>
        </View>
      ) : null}
      <Icon name="chevR" size={16} color={colors.faintForeground} />
    </Pressable>
  );
}
