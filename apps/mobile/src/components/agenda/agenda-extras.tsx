import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter, type Href } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  agendaHref,
  communityAgendaApi,
  todayAgendaCopy,
  type TodayAgendaItem,
} from '@fatia/api-client';
import { ChipIcon, todayCard } from '@/components/today/parts';
import { Switch, cn } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { colors } from '@/theme/colors';
import { listEntering } from '@/theme/motion';
import { agendaError, agendaKeys } from './agenda-ui';

/**
 * O cartão da agenda no Hoje (Al-H1b), espelho de
 * `apps/web/src/components/agenda/agenda-today.tsx`: a aula de hoje com "Vou"
 * e, depois do fim, "Registrar a aula" em 1 toque. Some quando não há nada.
 */
export function AgendaTodayCards() {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const today = useQuery({
    queryKey: agendaKeys.today,
    queryFn: () => communityAgendaApi.today(),
    staleTime: 60_000,
  });
  const register = useMutation({
    mutationFn: (item: TodayAgendaItem) =>
      communityAgendaApi.registerSession(item.groupId, item.occurrence.id),
    onSuccess: (r) => {
      toast.show({ message: `Aula registrada · ${r.durationMin} min` });
      void qc.invalidateQueries({ queryKey: agendaKeys.today });
      void qc.invalidateQueries({ queryKey: ['workout'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.show({ message: agendaError(err, 'Não deu para registrar agora.') }),
  });
  if (!today.data?.length) return null;
  return (
    <>
      {today.data.map((item) => {
        const c = todayAgendaCopy(item);
        const key = `${item.groupId}-${item.occurrence.id}`;
        if (c.action === 'register') {
          return (
            <Animated.View
              key={key}
              entering={listEntering(1)}
              className={cn(todayCard, 'gap-2.5 px-4 py-3.5')}
              style={{ borderWidth: 1.5, borderColor: colors.primary }}
            >
              <View className="flex-row items-center gap-3">
                <ChipIcon icon="cal" tone="lime" />
                <View className="min-w-0 flex-1">
                  <Text className="font-bold text-foreground">{c.title}</Text>
                  <Text className="text-b2 text-muted-foreground">{c.eyebrow}</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={register.isPending}
                onPress={() => register.mutate(item)}
                className={cn(
                  'h-[52px] items-center justify-center rounded-field bg-primary',
                  register.isPending && 'opacity-60',
                )}
              >
                <Text className="text-[15px] font-bold text-primary-foreground">{c.line}</Text>
              </Pressable>
            </Animated.View>
          );
        }
        const href =
          c.action === 'view_session' && item.occurrence.registeredSessionId
            ? `/workout/history/${item.occurrence.registeredSessionId}`
            : agendaHref(item.groupId, item.occurrence.id);
        return (
          <Animated.View key={key} entering={listEntering(1)}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${c.eyebrow}. ${c.title}. ${c.line}`}
              onPress={() => router.push(href as Href)}
              className={cn(todayCard, 'flex-row items-center gap-3 px-4 py-3.5')}
              style={{ borderWidth: 1.5, borderColor: colors.brand }}
            >
              <ChipIcon
                icon={c.action === 'view_session' ? 'check' : 'cal'}
                tone={c.action === 'view_session' ? 'lime' : 'brand'}
              />
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-semibold uppercase text-faint">{c.eyebrow}</Text>
                <Text className="font-bold text-foreground">{c.title}</Text>
                <Text className="text-b2 text-muted-foreground">{c.line}</Text>
              </View>
              <View className="h-[34px] items-center justify-center rounded-chip bg-muted px-3.5">
                <Text className="text-[13px] font-bold text-foreground">{c.actionLabel}</Text>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </>
  );
}

/** "Vou" na agenda, em Sobre (#393, #397): a foto para quem vai e o lembrete de 1 h. */
export function AgendaPreferencesSection({ groupId }: { groupId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const prefs = useQuery({
    queryKey: agendaKeys.preferences(groupId),
    queryFn: () => communityAgendaApi.preferences(groupId),
  });
  const save = useMutation({
    mutationFn: (input: { showPhoto?: boolean; remind1h?: boolean }) =>
      communityAgendaApi.setPreferences(groupId, input),
    onSuccess: (p) => {
      qc.setQueryData(agendaKeys.preferences(groupId), p);
      void qc.invalidateQueries({ queryKey: agendaKeys.all(groupId) });
    },
    onError: () => toast.show({ message: 'Não deu para salvar agora.' }),
  });
  if (!prefs.data) return null;
  const p = prefs.data;
  return (
    <View className="gap-2">
      <Text className="px-1 text-eb uppercase text-muted-foreground">Agenda</Text>
      <View className="min-h-14 flex-row items-center gap-3 rounded-[18px] bg-card px-4 py-2">
        <View className="flex-1">
          <Text className="text-sm font-semibold text-foreground">
            Mostrar minha foto para quem vai
          </Text>
          <Text className="text-xs text-muted-foreground">
            Só aparece quando 5 ou mais pessoas marcam Vou.
          </Text>
        </View>
        <Switch
          checked={p.showPhoto}
          onCheckedChange={(v) => save.mutate({ showPhoto: v })}
          label="Mostrar minha foto para quem vai"
        />
      </View>
      <View className="min-h-14 flex-row items-center gap-3 rounded-[18px] bg-card px-4 py-2">
        <View className="flex-1">
          <Text className="text-sm font-semibold text-foreground">Lembrar 1 h antes</Text>
          <Text className="text-xs text-muted-foreground">
            Das aulas e eventos em que você marcou Vou.
          </Text>
        </View>
        <Switch
          checked={p.remind1h}
          onCheckedChange={(v) => save.mutate({ remind1h: v })}
          label="Lembrar 1 h antes"
        />
      </View>
    </View>
  );
}
