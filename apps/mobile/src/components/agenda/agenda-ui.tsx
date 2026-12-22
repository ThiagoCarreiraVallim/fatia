import { surface } from '@fatia/design';
import { useState } from 'react';
import { PageLink } from '@/components/layout/page-focus';
import { haptic } from '@/theme/haptics';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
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
  upcomingEventLine,
  type AgendaGoing,
  type AgendaInterestResult,
  type AgendaOccurrence,
  type AgendaPreferences,
  type ModalityTone,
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
                key={`${a.initials}-${i}`}
                source={{ uri: a.avatarUrl }}
                accessibilityIgnoresInvertColors
                style={{ width: 28, height: 28, borderRadius: 14, marginLeft: i ? -8 : 0 }}
              />
            ) : (
              <View
                key={`${a.initials}-${i}`}
                style={{ marginLeft: i ? -8 : 0 }}
                className="h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-brand-soft"
              >
                <Text className="text-[10px] font-bold text-brand">{a.initials}</Text>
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
      haptic('confirmation');
      void qc.invalidateQueries({ queryKey: agendaKeys.today });
      if (r.showSheet) setSheet(r.preferences);
      else
        toast.show({
          message: r.interested
            ? r.preferences.remind1h
              ? 'Marcado · lembramos 1 h antes'
              : 'Marcado'
            : 'Desmarcado.',
        });
    },
    onError: (err) =>
      toast.show({ message: agendaError(err, 'Não deu para marcar agora. Tente de novo.') }),
  });
  return { toggle, sheet, closeSheet: () => setSheet(null) };
}

export function InterestButton({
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
      onPress={() => onToggle(!on)}
      className={cn(
        'flex-row items-center justify-center gap-1.5',
        size === 'lg'
          ? 'min-h-[52px] rounded-field px-6'
          : 'min-h-11 min-w-[72px] rounded-chip px-3.5',
        on ? 'bg-brand' : 'bg-card',
        pending && 'opacity-60',
      )}
    >
      <Icon
        name={on ? 'check' : 'plus'}
        size={16}
        color={on ? colors.brandForeground : colors.foreground}
      />
      <Text
        className={cn(
          'font-bold',
          size === 'lg' ? 'text-[15px]' : 'text-sm',
          on ? 'text-brand-foreground' : 'text-foreground',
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
            {`Vale para os próximos eventos${groupName ? ` da ${groupName}` : ''}. Dá para mudar em Comunidade → Sobre.`}
          </DrawerDescription>
        </DrawerHeader>
        <View className="gap-2">
          <View className="min-h-14 flex-row items-center gap-3 rounded-[18px] bg-card px-4 py-2">
            <View className="flex-1">
              <Text className="text-sm font-semibold">Mostrar minha foto para quem vai</Text>
              <Text className="text-xs text-muted-foreground">
                {showPhoto
                  ? 'Ligado: aparece quando 5 ou mais marcam Vou'
                  : 'Desligado: você entra só no número'}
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
              <Text className="text-xs text-muted-foreground">
                Notificação da agenda da comunidade
              </Text>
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

const TONE_BG: Record<ModalityTone, string> = {
  brand: 'bg-brand',
  water: 'bg-water',
  danger: 'bg-danger',
  steps: 'bg-steps',
  protein: 'bg-protein',
};

/**
 * Uma aula do dia (Cm-23), dentro do cartão da lista: hora e duração, a
 * barrinha da modalidade, nome, professor e sala; à direita "VOU" em 1 toque
 * (ou "CANCELADA").
 */
export function OccurrenceRow({
  groupId,
  occurrence: o,
  timezone,
  tone,
  first,
  pending,
  onToggle,
  offline,
}: {
  groupId: string;
  occurrence: AgendaOccurrence;
  timezone: string;
  tone: ModalityTone;
  first?: boolean;
  pending: boolean;
  onToggle: (on: boolean) => void;
  offline?: boolean;
}) {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 340;
  const hint = deviceTimeHint(o.startsAt, timezone);
  const ended = new Date(o.endsAt) <= new Date();
  return (
    <View
      className={cn(
        'gap-3 py-3',
        stacked ? 'items-start' : 'flex-row items-center',
        !first && 'border-t border-border',
        o.canceled && 'opacity-80',
      )}
    >
      <PageLink
        accessibilityLabel={`${o.title}, ${formatMinute(o.startMinute)}, ${o.durationMin} minutos${
          o.canceled ? ', cancelada' : ''
        }`}
        onPress={() => router.push(agendaHref(groupId, o.id) as Href)}
        className={cn('min-w-0 min-h-11 gap-3', stacked ? 'w-full' : 'flex-1 flex-row')}
      >
        <View
          className={cn(
            'shrink-0',
            stacked ? 'flex-row flex-wrap items-center gap-3' : 'min-w-16 justify-between',
          )}
        >
          <Text
            className={cn(
              'font-display text-[17px] tabular-nums',
              o.canceled ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {formatMinute(o.startMinute)}
          </Text>
          <Text className="text-xs text-faint">{o.durationMin} min</Text>
        </View>
        <View className={cn('rounded-full', stacked ? 'h-[3px] w-10' : 'w-[3px]', TONE_BG[tone])} />
        <View className={cn('min-w-0', !stacked && 'flex-1')}>
          <Text
            className={cn(
              'font-semibold',
              o.canceled ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {o.title}
          </Text>
          <Text className="text-xs text-muted-foreground">
            {o.canceled
              ? `Cancelada${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
              : occurrencePlaceLabel(o) || (o.kind === 'event' ? 'Evento' : 'Aula')}
          </Text>
          {hint && !o.canceled ? <Text className="text-[11px] text-faint">{hint}</Text> : null}
        </View>
      </PageLink>
      {o.canceled ? (
        <View className="rounded-pill bg-danger/15 px-2.5 py-1">
          <Text className="text-[11px] font-bold uppercase text-danger">Cancelada</Text>
        </View>
      ) : ended || offline ? (
        o.interested ? (
          <View className="rounded-pill bg-brand/20 px-2.5 py-1">
            <Text className="text-[11px] font-extrabold uppercase text-brand">Vou</Text>
          </View>
        ) : null
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: o.interested, disabled: pending }}
          accessibilityLabel={o.interested ? `Desmarcar Vou em ${o.title}` : `Vou em ${o.title}`}
          disabled={pending}
          onPress={() => onToggle(!o.interested)}
          className={cn(
            'min-h-11 min-w-16 items-center justify-center rounded-pill px-3',
            o.interested ? 'bg-brand' : 'border-[1.5px] border-border',
            pending && 'opacity-60',
          )}
        >
          <Text
            className={cn(
              'text-[12px] font-extrabold uppercase',
              o.interested ? 'text-brand-foreground' : 'text-muted-foreground',
            )}
          >
            Vou
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** A capa do evento: a foto, ou o degradê na cor da comunidade. */
export function EventCover({
  coverUrl,
  online,
  height,
  rounded,
  children,
}: {
  coverUrl: string | null;
  online: boolean;
  height: number;
  rounded?: number;
  children?: React.ReactNode;
}) {
  const [a, b] = online ? ['#7c3aed', '#1a0c2e'] : [colors.brand, '#1a0c02'];
  return (
    <View style={{ height, borderRadius: rounded ?? 0, overflow: 'hidden' }}>
      {coverUrl ? (
        <Image
          source={{ uri: coverUrl }}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        />
      ) : (
        <View
          style={{
            position: 'absolute',
            inset: 0,
            experimental_backgroundImage: `linear-gradient(150deg, ${a}, ${b})`,
            backgroundColor: a,
          }}
        />
      )}
      {children}
    </View>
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
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  return (
    <PageLink
      accessibilityLabel={`${e.title}, ${upcomingEventLine(e)}`}
      onPress={() => router.push(agendaHref(groupId, e.id) as Href)}
      className={`w-[248px] overflow-hidden ${surface.card}`}
    >
      <EventCover coverUrl={null} online={e.online} height={fontScale > 1.25 ? 116 : 76}>
        <View className="absolute bottom-2.5 left-3 rounded-pill bg-black/45 px-2.5 py-1">
          <Text className="text-[11px] font-extrabold uppercase text-white">
            {e.online ? 'Online' : 'Presencial'}
          </Text>
        </View>
        {e.interested ? (
          <View className="absolute right-3 top-3 rounded-pill bg-brand px-2.5 py-1">
            <Text className="text-[11px] font-extrabold uppercase text-brand-foreground">Vou</Text>
          </View>
        ) : null}
      </EventCover>
      <View className="px-3.5 py-3">
        <Text className="font-semibold text-foreground">{e.title}</Text>
        <Text className="text-xs text-muted-foreground">
          {e.canceled ? 'Cancelado' : upcomingEventLine(e)}
        </Text>
      </View>
    </PageLink>
  );
}
