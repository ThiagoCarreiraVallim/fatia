import { HabitFrequency, HabitKind } from '@fatia/db';

/**
 * A biblioteca padrão de hábitos (#390, Al-S2b e Pn-34), igual para todo
 * mundo. Fica no código, como as novidades (#387): muda com o app, sem linha
 * no banco. A comunidade monta a dela em `HabitTemplate`.
 *
 * Nada aqui mede corpo nem comida (ADR 027): são hábitos de rotina.
 */
export interface LibraryHabit {
  key: string;
  name: string;
  emoji: string;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
  /** Lembrete sugerido, em minutos do dia. */
  reminderMinute: number | null;
}

const daily = (
  key: string,
  name: string,
  emoji: string,
  kind: HabitKind,
  target: number | null,
  unit: string | null,
  reminderMinute: number | null,
): LibraryHabit => ({
  key,
  name,
  emoji,
  kind,
  target,
  unit,
  frequency: HabitFrequency.DAILY,
  weekdays: [],
  timesPerWeek: null,
  reminderMinute,
});

export const HABIT_LIBRARY: readonly LibraryHabit[] = [
  daily('alongar', 'Alongar', '🧘', HabitKind.DURATION, 10, 'min', 19 * 60),
  daily('dormir-cedo', 'Dormir antes das 23h', '😴', HabitKind.BOOLEAN, null, null, 22 * 60),
  daily('ler', 'Ler', '📖', HabitKind.DURATION, 15, 'min', 21 * 60),
  daily('meditar', 'Meditar', '🌿', HabitKind.DURATION, 5, 'min', 7 * 60),
  daily('sem-tela', 'Sem tela antes de dormir', '📵', HabitKind.BOOLEAN, null, null, 22 * 60),
  daily('frutas', 'Comer frutas', '🍎', HabitKind.COUNT, 2, 'porções', null),
  daily('vitamina', 'Tomar a vitamina', '💊', HabitKind.BOOLEAN, null, null, 8 * 60),
  {
    key: 'caminhar',
    name: 'Caminhar 30 min',
    emoji: '🚶',
    kind: HabitKind.BOOLEAN,
    target: null,
    unit: null,
    frequency: HabitFrequency.TIMES_PER_WEEK,
    weekdays: [],
    timesPerWeek: 3,
    reminderMinute: 18 * 60,
  },
  {
    key: 'mobilidade',
    name: 'Mobilidade',
    emoji: '🤸',
    kind: HabitKind.DURATION,
    target: 10,
    unit: 'min',
    frequency: HabitFrequency.WEEKDAYS,
    weekdays: [1, 3, 5],
    timesPerWeek: null,
    reminderMinute: null,
  },
];

export function libraryHabit(key: string): LibraryHabit | undefined {
  return HABIT_LIBRARY.find((h) => h.key === key);
}
