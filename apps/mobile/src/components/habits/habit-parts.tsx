import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { habitKindChip, habitStreakLabel, habitSubline, type Habit } from '@fatia/api-client';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import { colors } from '@/theme/colors';

/**
 * O cartão de hábito (Al-S2): o quadrado marca em um toque; o resto abre a
 * edição. Selo do tipo, a linha de baixo ("todo dia", "12/20 min", "3× na
 * semana · 2/3"), o sino com a hora e, à direita, a sequência ("13 dias").
 * Feito, o cartão fica verde. Usado na lista e, compacto, no Hoje.
 */
export function HabitRow({
  habit,
  onToggle,
  onOpen,
  busy = false,
  compact = false,
}: {
  habit: Habit;
  onToggle: () => void;
  onOpen?: () => void;
  busy?: boolean;
  compact?: boolean;
}) {
  const done = habit.today.done;
  const streak = habitStreakLabel(habit);
  const sub = habitSubline(habit);
  return (
    <View
      className={cn(
        'flex-row items-center gap-3 rounded-card',
        compact ? 'px-3 py-2.5' : 'px-4 py-3.5',
        done ? 'bg-primary/15' : 'bg-card',
      )}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Marcar ${habit.name}`}
        accessibilityState={{ checked: done, disabled: busy }}
        disabled={busy}
        onPress={onToggle}
        hitSlop={8}
        className={cn(
          'h-8 w-8 items-center justify-center rounded-[12px]',
          done ? 'bg-primary' : 'border-2 border-border-strong',
        )}
      >
        {done ? <Icon name="check" size={16} color={colors.primaryForeground} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={`${habit.name}, ${habitKindChip(habit)}, ${sub}${streak ? `, ${streak} seguidos` : ''}`}
        accessibilityHint={onOpen ? 'Abre a edição' : undefined}
        disabled={!onOpen}
        onPress={onOpen}
        className="min-w-0 flex-1 flex-row items-center gap-2"
      >
        <View className="min-w-0 flex-1 gap-[3px]">
          <Text numberOfLines={1} className="font-sans-bold text-[15px] text-foreground">
            {habit.name}
          </Text>
          <View className="flex-row flex-wrap items-center gap-1.5">
            <View className="rounded-md bg-surface-3 px-[7px] py-0.5">
              <Text className="font-sans-bold text-[11px] text-muted-foreground">
                {habitKindChip(habit)}
              </Text>
            </View>
            <Text className="text-xs text-faint">{sub}</Text>
            {habit.reminder?.enabled ? (
              <View
                accessible
                accessibilityLabel={`Lembrete às ${habit.reminder.time}`}
                className="flex-row items-center gap-[3px]"
              >
                <Icon name="bell" size={12} color={colors.mutedForeground} />
                <Text className="text-xs text-muted-foreground">{habit.reminder.time}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {streak ? <Text className="text-xs text-faint">{streak}</Text> : null}
      </Pressable>
    </View>
  );
}

/** O anel do "3 de 5" (Al-S2): a parte feita em verde, o check quando o dia fecha. */
export function HabitsRing({ done, due }: { done: number; due: number }) {
  const pct = due === 0 ? 0 : Math.min(100, Math.round((done / due) * 100));
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <View
      className="h-16 w-16 items-center justify-center"
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={64} height={64} viewBox="0 0 36 36" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={18} cy={18} r={r} fill="none" strokeWidth={4} stroke={colors.surface3} />
        <Circle
          cx={18}
          cy={18}
          r={r}
          fill="none"
          strokeWidth={4}
          strokeLinecap="round"
          stroke={colors.primary}
          strokeDasharray={`${c}`}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </Svg>
      {due > 0 && done >= due ? (
        <View className="absolute">
          <Icon name="check" size={20} color={colors.primary} />
        </View>
      ) : null}
    </View>
  );
}
