import { Image, Linking, Pressable, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  agendaKeys,
  useInterest,
} from '@/components/agenda/agenda-ui';
import { Screen } from '@/components/layout/screen';
import { Button, EmptyState, LoadingState, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { colors } from '@/theme/colors';
import { webAppUrl } from '@/components/profile/legal';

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
    <View className="flex-row items-start gap-3 py-2.5">
      <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-xl bg-muted">
        <Icon name={icon} size={16} color={colors.mutedForeground} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-xs text-faint">{label}</Text>
        {children}
      </View>
    </View>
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

/**
 * O detalhe da aula ou do evento (Cm-24 a Cm-24g, #397), espelho da web. O
 * mapa e a reserva abrem fora do Fatia; "Registrar a aula" vira treino da
 * pessoa depois do fim.
 */
export default function AgendaOccurrenceScreen() {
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
  const tipo = o.modality ?? (o.kind === 'class' ? 'Aula' : 'Evento');
  const hint = deviceTimeHint(o.startsAt, o.timezone);
  const estado = registerState(o);
  const local = o.location ?? o.room;

  return (
    <Screen onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <View className="gap-4 px-5 pb-8 pt-4">
        {o.coverUrl ? (
          <Image
            source={{ uri: o.coverUrl }}
            accessibilityIgnoresInvertColors
            style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 20 }}
          />
        ) : null}
        <View className="gap-1">
          <Text className="text-eb uppercase text-brand">
            {o.online ? `${tipo} · online` : tipo}
          </Text>
          <Text
            accessibilityRole="header"
            className={cn(
              'font-display text-h2',
              o.canceled ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {o.title}
          </Text>
        </View>

        {o.canceled ? (
          <View accessibilityRole="alert" className="gap-1 rounded-card bg-danger/10 px-4 py-3.5">
            <Text className="font-bold text-danger">
              {o.kind === 'class' ? 'Aula cancelada' : 'Evento cancelado'}
            </Text>
            {o.canceledReason ? (
              <Text className="text-sm text-foreground">{o.canceledReason}</Text>
            ) : null}
            {o.rescheduledTo ? (
              <Text className="text-sm text-muted-foreground">
                Nova data:{' '}
                {new Intl.DateTimeFormat('pt-BR', {
                  timeZone: o.timezone,
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(o.rescheduledTo))}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View className="rounded-card bg-card px-4 py-1.5">
          <InfoRow icon="cal" label="Quando">
            <Text className="text-sm font-semibold text-foreground">
              {longDateLabel(o.date).replace(/^./, (c) => c.toUpperCase())}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {formatMinute(o.startMinute)} · {o.durationMin} min
              {o.edited ? ' · horário mudou' : ''}
            </Text>
            {hint ? <Text className="text-xs text-faint">{hint}</Text> : null}
          </InfoRow>
          {local || o.online ? (
            <InfoRow icon={o.online ? 'link' : 'pin'} label="Onde">
              {o.online ? (
                o.onlineUrl ? (
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(o.onlineUrl!)}
                  >
                    <Text className="text-sm font-semibold text-primary-text underline">
                      Entrar no evento online
                    </Text>
                  </Pressable>
                ) : (
                  <Text className="text-sm font-semibold text-foreground">Online</Text>
                )
              ) : (
                <>
                  <Text className="text-sm font-semibold text-foreground">{local}</Text>
                  {o.location ? (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => void Linking.openURL(mapHref(o.location!))}
                      className="mt-1 min-h-9 flex-row items-center gap-1"
                    >
                      <Icon name="pin" size={14} color={colors.primaryText} />
                      <Text className="text-xs font-semibold text-primary-text">Ver no mapa</Text>
                    </Pressable>
                  ) : null}
                </>
              )}
            </InfoRow>
          ) : null}
          {o.hostName ? (
            <InfoRow icon="user" label={o.kind === 'class' ? 'Professor' : 'Quem conduz'}>
              <Text className="text-sm font-semibold text-foreground">{o.hostName}</Text>
            </InfoRow>
          ) : null}
        </View>

        {o.description ? (
          <Text className="px-1 text-sm text-muted-foreground">{o.description}</Text>
        ) : null}

        {!o.canceled ? (
          <View className="gap-3 rounded-card bg-card px-4 py-4">
            <GoingSummary going={o.going} interested={o.interested} />
            {estado === 'before' ? (
              <VouButton
                size="lg"
                occurrence={o}
                pending={toggle.isPending}
                onToggle={(on) => toggle.mutate({ id: o.id, on })}
              />
            ) : null}
            {estado === 'can_register' ? (
              <View className="gap-2">
                <Text className="text-sm font-semibold text-foreground">
                  {o.interested ? 'Você marcou Vou. Foi?' : 'Você foi?'}
                </Text>
                <Button size="xl" disabled={register.isPending} onPress={() => register.mutate()}>
                  {`Registrar a aula · ${o.durationMin} min`}
                </Button>
                <Text className="text-xs text-faint">
                  Vira um treino seu, de aula em grupo, sem séries.
                </Text>
              </View>
            ) : null}
            {estado === 'registered' ? (
              <View className="flex-row items-center gap-3 rounded-field bg-primary-soft px-4 py-3">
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
            <Text className="text-xs text-faint">{INTEREST_DISCLAIMER}</Text>
          </View>
        ) : null}

        {!o.canceled ? (
          <View className="gap-2">
            <Button
              variant="outline"
              onPress={() =>
                void shareIcs(o).then((ok) => {
                  if (!ok) toast.show({ message: 'Este aparelho não abre o calendário por aqui.' });
                })
              }
            >
              Adicionar ao calendário
            </Button>
            {o.bookingUrl ? (
              <>
                <Button variant="outline" onPress={() => void Linking.openURL(o.bookingUrl!)}>
                  Reservar no app da academia
                </Button>
                <Text className="px-1 text-xs text-faint">
                  A reserva é no app da academia: o Fatia não fica sabendo.
                </Text>
              </>
            ) : null}
          </View>
        ) : null}
      </View>
      <InterestSheet
        key={sheet ? 'aberta' : 'fechada'}
        groupId={groupId}
        preferences={sheet}
        onClose={closeSheet}
      />
    </Screen>
  );
}
