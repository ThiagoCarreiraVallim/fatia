import { Pressable, View } from 'react-native';
import { habitWeekLabel, type Habit } from '@fatia/api-client';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import { colors } from '@/theme/colors';

/**
 * A linha de hábito (Al-S2): o círculo marca em um toque; o resto abre a
 * edição. Usada na lista e no cartão do Hoje.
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
  const detail = [habit.targetLabel, compact ? null : habitWeekLabel(habit)]
    .filter(Boolean)
    .join(' · ');
  return (
    <View className={cn('flex-row items-center gap-3', compact ? 'py-1.5' : 'py-3')}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Marcar ${habit.name}`}
        accessibilityState={{ checked: done, disabled: busy }}
        disabled={busy}
        onPress={onToggle}
        hitSlop={6}
        className={cn(
          'h-9 w-9 items-center justify-center rounded-full',
          done ? 'bg-primary' : 'border-2 border-border-strong',
        )}
      >
        {done ? <Icon name="check" size={18} color={colors.primaryForeground} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={`${habit.name}${detail ? `, ${detail}` : ''}`}
        accessibilityHint={onOpen ? 'Abre a edição' : undefined}
        disabled={!onOpen}
        onPress={onOpen}
        className="min-w-0 flex-1 flex-row items-center gap-2"
      >
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={1}
            className={cn(
              'font-sans-semibold text-[15px]',
              done ? 'text-muted-foreground' : 'text-foreground',
            )}
          >
            {habit.emoji ? `${habit.emoji} ` : ''}
            {habit.name}
          </Text>
          {detail ? (
            <Text numberOfLines={1} className="text-xs text-faint">
              {detail}
            </Text>
          ) : null}
        </View>
        {habit.reminder?.enabled ? (
          <View accessible accessibilityLabel={`Lembrete às ${habit.reminder.time}`}>
            <Icon name="bell" size={16} color={colors.faintForeground} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
