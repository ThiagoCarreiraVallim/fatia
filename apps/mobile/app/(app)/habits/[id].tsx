import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { habitsApi } from '@fatia/api-client';
import { HabitForm } from '@/components/habits/habit-form';
import { habitFormMode, habitKey, initialHabitInput } from '@/components/habits/habit-view';
import { Screen } from '@/components/layout/screen';
import { ErrorState, LoadingState } from '@/components/ui';

/**
 * Editar um hábito (#390, Al-S2c) ou, com `?accept=1`, aceitar com ajuste o
 * que a equipe mandou (Al-S2d): o mesmo formulário, e o salvar vira o aceite.
 */
export default function HabitScreen() {
  const { id, accept } = useLocalSearchParams<{ id: string; accept?: string }>();
  const habit = useQuery({ queryKey: habitKey(id), queryFn: () => habitsApi.get(id) });

  if (habit.isPending || habit.isError) {
    return (
      <Screen>
        {habit.isPending ? (
          <LoadingState />
        ) : (
          <ErrorState error={habit.error} onRetry={() => habit.refetch()} />
        )}
      </Screen>
    );
  }
  // Só o pendente pode ser aceito; um link velho com `accept=1` vira edição.
  const mode = habit.data.status === 'PENDING' ? habitFormMode({ id, accept }) : 'edit';
  return (
    <HabitForm
      key={`${id}-${mode}`}
      mode={mode}
      habitId={id}
      title={mode === 'accept' ? 'Ajustar hábito' : undefined}
      initial={initialHabitInput({ habit: habit.data })}
    />
  );
}
