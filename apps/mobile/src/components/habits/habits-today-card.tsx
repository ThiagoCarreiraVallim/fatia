import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { habitsApi } from '@fatia/api-client';
import { Eyebrow, todayCard } from '@/components/today/parts';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';
import { listEntering } from '@/theme/motion';
import { HabitRow } from './habit-parts';
import { HABITS_KEY, habitsCountLabel } from './habit-view';
import { useHabitLog } from './use-habit-log';

/** Quantos hábitos do dia o cartão mostra; o resto fica na lista. */
const SHOWN = 3;

/**
 * "Hábitos x de y" no Hoje (#390, Al-S2): os hábitos de hoje que faltam com a
 * marca de um toque; o título abre a lista. Sem hábito nenhum, um convite
 * curto para a biblioteca.
 */
export function HabitsTodayCard() {
  const router = useRouter();
  const list = useQuery({ queryKey: HABITS_KEY, queryFn: () => habitsApi.today() });
  const log = useHabitLog();
  const data = list.data;
  if (!data) return null;

  const due = data.items.filter((h) => h.today.due);
  // Os que faltam primeiro: o feito continua visível para desmarcar.
  const shown = [...due.filter((h) => !h.today.done), ...due.filter((h) => h.today.done)].slice(
    0,
    SHOWN,
  );
  const empty = data.items.length === 0;

  return (
    <Animated.View entering={listEntering(7)} className={todayCard}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={empty ? 'Hábitos' : `Hábitos, ${habitsCountLabel(data)}`}
        onPress={() => router.push('/habits')}
        className="flex-row items-center justify-between"
      >
        <View className="flex-row items-center gap-2">
          <Icon name="habit" size={18} color={colors.brand} />
          <Text accessibilityRole="header" className="text-[15px] font-bold text-foreground">
            Hábitos
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          {!empty ? <Text className="text-xs text-faint">{habitsCountLabel(data)}</Text> : null}
          <Icon name="chevR" size={16} color={colors.faintForeground} />
        </View>
      </Pressable>

      {data.pending.length > 0 ? (
        <Eyebrow className="text-primary-text">
          {data.pending.length === 1
            ? '1 hábito da equipe para aceitar'
            : `${data.pending.length} hábitos da equipe para aceitar`}
        </Eyebrow>
      ) : null}

      {empty ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/habits')}>
          <Text className="text-b2 text-muted-foreground">
            Nenhum hábito ainda. Escolher na biblioteca
          </Text>
        </Pressable>
      ) : shown.length === 0 ? (
        <Text className="text-b2 text-muted-foreground">{data.message}</Text>
      ) : (
        shown.map((h) => (
          <HabitRow
            key={h.id}
            habit={h}
            compact
            busy={log.isPending && log.variables?.habit.id === h.id}
            onToggle={() => log.mutate({ habit: h, date: data.date })}
          />
        ))
      )}
    </Animated.View>
  );
}
