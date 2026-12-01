export {
  habitProgressMessage,
  applyHabitLog,
  replaceHabit,
  removeHabit,
  habitsCountLabel,
  habitFormMode,
  initialHabitInput,
  parseTargetText,
  toggleWeekday,
  withHabitKind,
  DEFAULT_REMINDER_TIME,
  stepReminder,
  habitInputForSave,
  type HabitFormMode,
} from '@fatia/api-client';

/**
 * Hábitos no app (#390, Al-S2 a S2d), sem React: a marcação otimista da lista
 * e as regras do formulário. A API confere tudo de novo.
 */

export const HABITS_KEY = ['habits', 'today'] as const;
export const HABIT_LIBRARY_KEY = ['habits', 'library'] as const;
export const habitKey = (id: string) => ['habits', 'one', id] as const;
