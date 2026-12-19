import { useMutation, useQueryClient } from '@tanstack/react-query';
import { habitsApi, nextHabitValue, type Habit, type HabitsToday } from '@fatia/api-client';
import { useToast } from '@/components/ui';
import { haptic } from '@/theme/haptics';
import { WEEK_KEY } from '@/components/week/week-view';
import { applyHabitLog, HABITS_KEY, replaceHabit } from './habit-view';

/**
 * Marcar um hábito em um toque (Al-S2), na lista e no Hoje: a marca aparece
 * antes da resposta e volta atrás se a API recusar.
 */
export function useHabitLog() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ habit, date }: { habit: Habit; date: string }) =>
      habitsApi.log(habit.id, date, nextHabitValue(habit)),
    onMutate: async ({ habit }) => {
      await qc.cancelQueries({ queryKey: HABITS_KEY });
      const before = qc.getQueryData<HabitsToday>(HABITS_KEY);
      if (before) {
        qc.setQueryData<HabitsToday>(
          HABITS_KEY,
          applyHabitLog(before, habit.id, nextHabitValue(habit)),
        );
      }
      return { before };
    },
    onSuccess: (saved) => {
      haptic('confirmation');
      qc.setQueryData<HabitsToday>(HABITS_KEY, (old) => (old ? replaceHabit(old, saved) : old));
    },
    onError: (_e, _v, ctx) => {
      haptic('error');
      if (ctx?.before) qc.setQueryData(HABITS_KEY, ctx.before);
      toast.show({ message: 'Não deu para marcar o hábito. Tente de novo.' });
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: WEEK_KEY });
    },
  });
}
