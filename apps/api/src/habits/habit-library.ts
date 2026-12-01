import { HabitFrequency, HabitKind } from '@fatia/db';

/**
 * A biblioteca padrão de hábitos (#390, Al-S2b e Pn-34), igual para todo
 * mundo e na ordem da prancha. Fica no código, como as novidades (#387): muda
 * com o app, sem linha no banco. A comunidade monta a dela em `HabitTemplate`.
 *
 * Água e passos aqui são hábitos marcados à mão; o registro de água e de
 * passos do Hoje continua o mesmo, e o hábito não soma nele.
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

const habit = (
  key: string,
  name: string,
  emoji: string,
  kind: HabitKind,
  target: number | null,
  unit: string | null,
  timesPerWeek: number | null,
  reminderMinute: number | null,
): LibraryHabit => ({
  key,
  name,
  emoji,
  kind,
  target,
  unit,
  frequency: timesPerWeek ? HabitFrequency.TIMES_PER_WEEK : HabitFrequency.DAILY,
  weekdays: [],
  timesPerWeek,
  reminderMinute,
});

export const HABIT_LIBRARY: readonly LibraryHabit[] = [
  habit('agua', 'Beber 2,5 L de água', '💧', HabitKind.COUNT, 2500, 'ml', null, null),
  habit('dormir', 'Dormir 7 h', '😴', HabitKind.DURATION, 420, 'min', null, 22 * 60 + 30),
  habit('creatina', 'Creatina', '💊', HabitKind.BOOLEAN, null, null, null, 8 * 60),
  habit('alongar', 'Alongar 10 min', '🧘', HabitKind.DURATION, 10, 'min', 3, 19 * 60),
  habit('passos', '10 mil passos', '🚶', HabitKind.COUNT, 10_000, 'passos', null, null),
  habit('refrigerante', 'Sem refrigerante', '🥤', HabitKind.BOOLEAN, null, null, null, null),
  habit('ler', 'Ler 20 min', '📖', HabitKind.DURATION, 20, 'min', null, 21 * 60),
  habit('fruta', 'Comer fruta no lanche', '🍎', HabitKind.BOOLEAN, null, null, 5, null),
];

export function libraryHabit(key: string): LibraryHabit | undefined {
  return HABIT_LIBRARY.find((h) => h.key === key);
}
