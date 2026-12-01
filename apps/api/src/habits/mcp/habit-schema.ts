import { z } from 'zod';
import { HabitFrequency, HabitKind } from '@fatia/db';
import { HABIT_NAME_MAX, HABIT_TARGET_MAX } from '../habit-rules';

/** Os campos de um hábito nas tools (#390). O formato fino é do `normalizeHabit`. */
export const habitFields = {
  name: z.string().min(1).max(HABIT_NAME_MAX).describe('Nome do hábito (ex.: "Alongar")'),
  emoji: z.string().max(8).nullable().optional().describe('Emoji opcional'),
  kind: z
    .enum([HabitKind.BOOLEAN, HabitKind.COUNT, HabitKind.DURATION])
    .describe('BOOLEAN = sim/não; COUNT = número com meta (ex.: 8 copos); DURATION = minutos'),
  target: z
    .number()
    .int()
    .min(1)
    .max(HABIT_TARGET_MAX)
    .nullable()
    .optional()
    .describe('Meta do dia no COUNT (quantidade) e no DURATION (minutos). Sem efeito no BOOLEAN'),
  unit: z.string().max(20).nullable().optional().describe('Unidade do COUNT (ex.: "páginas")'),
  frequency: z
    .enum([HabitFrequency.DAILY, HabitFrequency.WEEKDAYS, HabitFrequency.TIMES_PER_WEEK])
    .describe('DAILY = todo dia; WEEKDAYS = nos dias de weekdays; TIMES_PER_WEEK = N vezes'),
  weekdays: z
    .array(z.number().int().min(1).max(7))
    .max(7)
    .optional()
    .describe('Só no WEEKDAYS: dias ISO (1 = segunda … 7 = domingo)'),
  timesPerWeek: z
    .number()
    .int()
    .min(1)
    .max(7)
    .nullable()
    .optional()
    .describe('Só no TIMES_PER_WEEK: de 1 a 7'),
  reminderTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional()
    .describe('Lembrete "hh:mm" no fuso da pessoa, de 5 em 5 minutos; null tira'),
};
