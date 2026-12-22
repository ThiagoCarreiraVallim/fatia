import { surface } from '@fatia/design';
import { Linking, Pressable, View, useWindowDimensions } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  InterestButton,
  agendaError,
  agendaKeys,
  useInterest,
} from '@/components/agenda/agenda-ui';
import { Screen } from '@/components/layout/screen';
import { webAppUrl } from '@/components/profile/legal';
import { Button, EmptyState, LoadingState, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { colors } from '@/theme/colors';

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

/** "Adicionar ao calendário": o `.ics` vai para a folha de compartilhar do sistema. */
async function shareIcs(o: AgendaOccurrenceDetail): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const f = new File(Paths.cache, icsFileName(o));
  if (f.exists) f.delete();
  f.create();
  f.write(buildIcs(o, `${webAppUrl()}/community/${o.groupId}/agenda/${o.id}`));
  await Sharing.shareAsync(f.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics' });
  return true;
}

function rescheduledLabel(iso: string, tz: string): string {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, dateStyle: 'short' }).format(
    new Date(iso),
  );
  return shortDateLabel(ymd);
}

function InfoLine({ icon, children }: { icon: 'cal' | 'pin' | 'link'; children: React.ReactNode }) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="mt-0.5">
        <Icon name={icon} size={18} color={colors.mutedForeground} />
      </View>
      <View className="min-w-0 flex-1">{children}</View>
    </View>
  );
}

/**
 * O detalhe da aula ou do evento (Cm-24 a Cm-24g, #397), espelho da web: a
 * capa, o tipo, o nome, quando, onde (mapa só com local), quem conduz, "N vão"
 * (só com 5+), a reserva no app da academia (abre fora), "Vou" e "Adicionar ao
 * calendário". Depois do fim, "Você foi?" e "Registrar a aula".
 */
export default function AgendaOccurrenceScreen() {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 370;
  const { groupId, occurrenceId: raw } = useLocalSearchParams<{
    groupId: string;
    occurrenceId: string;
  }>();
  const occurrenceId = decodeURIComponent(raw);
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const { toggle, sheet, closeSheet } = useInterest(groupId);
  const q = useQuery({
    queryKey: agendaKeys.occurrence(groupId, occurrenceId),
    queryFn: () => communityAgendaApi.detail(groupId, occurrenceId),
  });
  const register = useMutation({
    mutationFn: () => communityAgendaApi.registerSession(groupId, occurrenceId),
    onSuccess: (r) => {
      qc.setQueryData<AgendaOccurrenceDetail>(
        agendaKeys.occurrence(groupId, occurrenceId),
        (old) => (old ? { ...old, registeredSessionId: r.sessionId } : old),
      );
      void qc.invalidateQueries({ queryKey: agendaKeys.today });
      void qc.invalidateQueries({ queryKey: ['workout'] });
      toast.show({ message: `Aula registrada · ${r.durationMin} min` });
    },
    onError: (err) => toast.show({ message: agendaError(err, 'Não deu para registrar agora.') }),
  });

  if (q.isPending) return <LoadingState label="Carregando…" />;
  if (q.isError) {
    return (
      <Screen>
        <EmptyState
          title="Não deu para abrir esta aula"
          description="Ela pode ter saído da agenda."
          action={
            <Button variant="outline" onPress={() => router.back()}>
              Voltar
            </Button>
          }
        />
      </Screen>
    );
  }
  const o = q.data;
  const tipo = o.online
    ? 'Evento online'
    : [o.kind === 'event' ? 'Evento' : 'Aula', o.modality].filter(Boolean).join(' · ');
  const hint = deviceTimeHint(o.startsAt, o.timezone);
  const estado = registerState(o);
  const local = o.location ?? o.room;
  const onde = o.online
    ? 'Ao vivo pelo link · abre no horário'
    : local
      ? `${local} · ${o.groupName}`
      : null;

  return (
    <Screen onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <EventCover coverUrl={o.coverUrl} online={o.online} height={o.coverUrl ? 156 : 8} />
      <View className="gap-4 px-5 pb-8 pt-4">
        {o.canceled ? (
          <View
            accessibilityRole="alert"
            className="flex-row items-start gap-3 rounded-card border border-danger/40 bg-danger/10 px-4 py-3.5"
          >
            <Icon name="x" size={18} color={colors.danger} />
            <View className="min-w-0 flex-1">
              <Text className="font-semibold text-foreground">
                {o.kind === 'class' ? 'Cancelada' : 'Cancelado'}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {[
                  o.canceledReason,
                  o.rescheduledTo
                    ? `Remarcado para ${rescheduledLabel(o.rescheduledTo, o.timezone)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join('. ')}
              </Text>
            </View>
          </View>
        ) : null}

        <View className="gap-1">
          <Text className="text-eb uppercase text-brand">{tipo}</Text>
          <Text
            accessibilityRole="header"
            className={cn(
              'font-display text-h1',
              o.canceled ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {o.title}
          </Text>
        </View>

        <View className="gap-2.5">
          <InfoLine icon="cal">
            <Text className="text-[15px] text-foreground">
              {occurrenceWhenLabel(o)}
              {estado === 'can_register' || estado === 'registered' ? ' · já passou' : ''}
              {o.edited ? ' · horário mudou' : ''}
            </Text>
            {hint ? <Text className="text-xs text-faint">{hint}</Text> : null}
          </InfoLine>
          {onde ? (
            <InfoLine icon={o.online ? 'link' : 'pin'}>
              <Text className="text-[15px] text-foreground">{onde}</Text>
            </InfoLine>
          ) : null}
          {o.hostName ? (
            <View className="flex-row items-center gap-3">
              <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-protein/25">
                <Text className="text-[9px] font-bold text-protein">{initials(o.hostName)}</Text>
              </View>
              <Text className="shrink text-[15px] text-foreground">com {o.hostName}</Text>
            </View>
          ) : null}
        </View>

        <GoingSummary going={o.going} interested={o.interested} />

        {estado === 'can_register' ? (
          <View
            className={`gap-3 ${surface.card} p-4`}
            style={{ borderWidth: 1.5, borderColor: colors.primary }}
          >
            <Text className="font-semibold text-foreground">
              {o.interested ? 'Você marcou Vou. Foi?' : 'Você foi?'}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {`Registramos como treino: ${o.title} · ${o.durationMin} min · aula em grupo.`}
            </Text>
            <Button size="xl" disabled={register.isPending} onPress={() => register.mutate()}>
              {`Registrar a aula · ${o.durationMin} min`}
            </Button>
          </View>
        ) : null}
        {estado === 'registered' ? (
          <View className="flex-row items-center gap-3 rounded-card bg-primary/15 px-4 py-3.5">
            <Icon name="check" size={18} color={colors.primaryText} />
            <Text className="flex-1 text-sm font-semibold text-foreground">
              Aula registrada · {o.durationMin} min
            </Text>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => router.push(`/workout/history/${o.registeredSessionId}` as Href)}
            >
              <Text className="text-sm font-bold text-primary-text">Ver</Text>
            </Pressable>
          </View>
        ) : null}

        {o.bookingUrl && !o.canceled && estado === 'before' ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(o.bookingUrl!)}
            className={`min-h-16 flex-row items-center gap-3 ${surface.card} px-4`}
          >
            <Icon name="link" size={18} color={colors.mutedForeground} />
            <View>
              <Text className="font-semibold text-foreground">Reservar no app da academia</Text>
              <Text className="text-xs text-muted-foreground">abre fora do Fatia</Text>
            </View>
          </Pressable>
        ) : null}

        {!o.canceled && estado === 'before' ? (
          <View className={cn('gap-2', !stacked && 'flex-row')}>
            <InterestButton
              size="lg"
              occurrence={o}
              pending={toggle.isPending}
              onToggle={(on) => toggle.mutate({ id: o.id, on })}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                void shareIcs(o).then((ok) => {
                  if (!ok) toast.show({ message: 'Este aparelho não abre o calendário por aqui.' });
                })
              }
              className={cn(
                'min-h-[52px] flex-row items-center justify-center gap-2 rounded-field border border-border px-3 py-2',
                !stacked && 'flex-1',
              )}
            >
              <Icon name="cal" size={16} color={colors.foreground} />
              <Text className="shrink text-center text-[15px] font-semibold text-foreground">
                Adicionar ao calendário
              </Text>
            </Pressable>
          </View>
        ) : null}
        {!o.canceled ? <Text className="text-xs text-faint">{INTEREST_DISCLAIMER}</Text> : null}

        {!o.online && o.location ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Ver ${o.location} no mapa`}
            onPress={() => void Linking.openURL(mapHref(o.location!))}
            className="min-h-20 items-center justify-center rounded-card border border-border bg-card"
          >
            <View className="flex-row items-center gap-1.5 rounded-pill bg-brand px-3 py-1.5">
              <Icon name="pin" size={14} color={colors.brandForeground} />
              <Text className="text-xs font-extrabold uppercase text-brand-foreground">
                {o.location}
              </Text>
            </View>
          </Pressable>
        ) : null}

        {o.description ? (
          <Text className="text-[15px] text-muted-foreground">{o.description}</Text>
        ) : null}

        {o.online && o.onlineUrl && !o.canceled ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(o.onlineUrl!)}
            className="min-h-11 justify-center"
          >
            <Text className="text-sm font-semibold text-primary-text underline">
              Entrar no evento online
            </Text>
          </Pressable>
        ) : null}
      </View>
      <InterestSheet
        key={sheet ? 'aberta' : 'fechada'}
        groupId={groupId}
        groupName={o.groupName}
        preferences={sheet}
        onClose={closeSheet}
      />
    </Screen>
  );
}
