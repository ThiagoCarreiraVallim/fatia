import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { habitsApi } from '@fatia/api-client';
import { HabitForm } from '@/components/habits/habit-form';
import { HABIT_LIBRARY_KEY, initialHabitInput } from '@/components/habits/habit-view';
import { Screen } from '@/components/layout/screen';
import { LoadingState } from '@/components/ui';

/**
 * Novo hábito (#390, Al-S2b e Al-S2c): do zero, ou da biblioteca com
 * `?from=<chave>`, que já vem preenchido.
 */
export default function NewHabitScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const library = useQuery({
    queryKey: HABIT_LIBRARY_KEY,
    queryFn: () => habitsApi.library(),
    enabled: Boolean(from),
  });

  // Sem a biblioteca (erro de rede), o formulário abre vazio: dá para criar do zero.
  if (from && library.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  return (
    <HabitForm
      key={from ?? 'own'}
      mode="create"
      initial={initialHabitInput({ library: library.data, from })}
    />
  );
}
