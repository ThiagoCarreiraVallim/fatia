import { BadRequestException } from '@nestjs/common';
import { HabitFrequency, HabitKind } from '@fatia/db';
import {
  amountLabel,
  frequencyLabel,
  habitStreak,
  targetLabel,
  isDone,
  isDueToday,
  isoWeekday,
  isScheduled,
  normalizeHabit,
  weekProgress,
  type HabitRule,
} from '../habit-rules';

/** Semana de segunda 2026-11-23 a domingo 2026-11-29. */
const WEEK = [
  '2026-11-23',
  '2026-11-24',
  '2026-11-25',
  '2026-11-26',
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
];

const rule = (r: Partial<HabitRule>): HabitRule => ({
  kind: HabitKind.BOOLEAN,
  target: null,
  frequency: HabitFrequency.DAILY,
  weekdays: [],
  timesPerWeek: null,
  ...r,
});

describe('regras do hábito (#390)', () => {
  it('dia da semana ISO: segunda é 1, domingo é 7', () => {
    expect(isoWeekday('2026-11-23')).toBe(1);
    expect(isoWeekday('2026-11-29')).toBe(7);
  });

  describe('normalizeHabit', () => {
    it('sim/não não guarda meta nem unidade', () => {
      const h = normalizeHabit({
        name: '  Alongar  ',
        kind: HabitKind.BOOLEAN,
        target: 10,
        unit: 'min',
        frequency: HabitFrequency.DAILY,
        weekdays: [1, 2],
      });
      expect(h).toMatchObject({ name: 'Alongar', target: null, unit: null, weekdays: [] });
    });

    it('duração tem meta em minutos e unidade "min"', () => {
      const h = normalizeHabit({
        name: 'Alongar',
        kind: HabitKind.DURATION,
        target: 10,
        unit: 'horas',
        frequency: HabitFrequency.DAILY,
      });
      expect(h).toMatchObject({ target: 10, unit: 'min' });
    });

    it('número e duração exigem meta inteira de 1 em diante', () => {
      expect(() =>
        normalizeHabit({ name: 'Água', kind: HabitKind.COUNT, frequency: HabitFrequency.DAILY }),
      ).toThrow(BadRequestException);
      expect(() =>
        normalizeHabit({
          name: 'Água',
          kind: HabitKind.COUNT,
          target: 1.5,
          frequency: HabitFrequency.DAILY,
        }),
      ).toThrow(BadRequestException);
    });

    it('nome vazio, só controles ou longo demais é recusado', () => {
      for (const name of ['', '   ', '\u0000\u0001', 'x'.repeat(61)]) {
        expect(() =>
          normalizeHabit({ name, kind: HabitKind.BOOLEAN, frequency: HabitFrequency.DAILY }),
        ).toThrow(BadRequestException);
      }
    });

    it('dias da semana: ordena, tira repetidos e recusa fora de 1..7', () => {
      expect(
        normalizeHabit({
          name: 'Correr',
          kind: HabitKind.BOOLEAN,
          frequency: HabitFrequency.WEEKDAYS,
          weekdays: [5, 1, 3, 1],
        }).weekdays,
      ).toEqual([1, 3, 5]);
      expect(() =>
        normalizeHabit({
          name: 'Correr',
          kind: HabitKind.BOOLEAN,
          frequency: HabitFrequency.WEEKDAYS,
          weekdays: [0],
        }),
      ).toThrow(BadRequestException);
    });

    it('N vezes por semana vai de 1 a 7', () => {
      expect(() =>
        normalizeHabit({
          name: 'Ler',
          kind: HabitKind.BOOLEAN,
          frequency: HabitFrequency.TIMES_PER_WEEK,
          timesPerWeek: 8,
        }),
      ).toThrow(BadRequestException);
    });
  });

  it('feito: sim/não com qualquer marca; número só na meta', () => {
    expect(isDone(rule({}), 1)).toBe(true);
    expect(isDone(rule({}), 0)).toBe(false);
    expect(isDone(rule({ kind: HabitKind.COUNT, target: 8 }), 7)).toBe(false);
    expect(isDone(rule({ kind: HabitKind.COUNT, target: 8 }), 8)).toBe(true);
  });

  it('dias da semana: só vale nos dias escolhidos', () => {
    const seg = rule({ frequency: HabitFrequency.WEEKDAYS, weekdays: [1] });
    expect(isScheduled(seg, '2026-11-23')).toBe(true);
    expect(isScheduled(seg, '2026-11-24')).toBe(false);
  });

  describe('weekProgress', () => {
    const marks = new Map([
      ['2026-11-23', 1],
      ['2026-11-24', 1],
      ['2026-11-26', 1],
      ['2026-11-27', 1],
    ]);
    const valueOn = (d: string) => marks.get(d);

    it('todo dia: dias feitos de 7', () => {
      expect(weekProgress(rule({}), WEEK, valueOn)).toEqual({ done: 4, goal: 7 });
    });

    it('dias da semana: feito fora dos dias escolhidos não conta', () => {
      const r = rule({ frequency: HabitFrequency.WEEKDAYS, weekdays: [1, 3, 5] });
      expect(weekProgress(r, WEEK, valueOn)).toEqual({ done: 2, goal: 3 });
    });

    it('N vezes: para em N', () => {
      const r = rule({ frequency: HabitFrequency.TIMES_PER_WEEK, timesPerWeek: 3 });
      expect(weekProgress(r, WEEK, valueOn)).toEqual({ done: 3, goal: 3 });
    });
  });

  it('N vezes sai da lista de hoje quando a semana fechou, menos se foi feito hoje', () => {
    const r = rule({ frequency: HabitFrequency.TIMES_PER_WEEK, timesPerWeek: 2 });
    const marks = new Map([
      ['2026-11-23', 1],
      ['2026-11-24', 1],
    ]);
    expect(isDueToday(r, '2026-11-25', WEEK, (d) => marks.get(d))).toBe(false);
    expect(isDueToday(r, '2026-11-24', WEEK, (d) => marks.get(d))).toBe(true);
  });

  it('frequência por extenso, como a Al-S2', () => {
    expect(frequencyLabel(rule({}))).toBe('todo dia');
    expect(frequencyLabel(rule({ frequency: HabitFrequency.WEEKDAYS, weekdays: [1, 3, 5] }))).toBe(
      'seg, qua e sex',
    );
    expect(
      frequencyLabel(rule({ frequency: HabitFrequency.TIMES_PER_WEEK, timesPerWeek: 3 })),
    ).toBe('3× na semana');
  });

  it('valores na unidade da prancha: horas, litros e milhar', () => {
    expect(amountLabel(420, 'min')).toBe('7 h');
    expect(amountLabel(90, 'min')).toBe('1,5 h');
    expect(amountLabel(10, 'min')).toBe('10 min');
    expect(amountLabel(2500, 'ml')).toBe('2,5 L');
    expect(amountLabel(10000, 'passos')).toBe('10.000 passos');
    expect(targetLabel({ kind: HabitKind.BOOLEAN, target: null, unit: null })).toBeNull();
  });

  describe('habitStreak', () => {
    const add = (d: string, n: number) => {
      const t = new Date(`${d}T12:00:00Z`);
      t.setUTCDate(t.getUTCDate() + n);
      return t.toISOString().slice(0, 10);
    };
    it('conta os dias seguidos para trás; hoje sem marca não quebra', () => {
      const marks = new Set(['2026-11-27', '2026-11-28', '2026-11-25']);
      const v = (d: string) => (marks.has(d) ? 1 : undefined);
      expect(habitStreak(rule({}), '2026-11-29', v, add)).toBe(2);
      marks.add('2026-11-29');
      expect(habitStreak(rule({}), '2026-11-29', v, add)).toBe(3);
    });
    it('dias da semana pulam os dias em que o hábito não vale', () => {
      // seg 23, qua 25, sex 27 feitos; hoje é sáb 28 (não vale).
      const marks = new Set(['2026-11-23', '2026-11-25', '2026-11-27']);
      const r = rule({ frequency: HabitFrequency.WEEKDAYS, weekdays: [1, 3, 5] });
      expect(habitStreak(r, '2026-11-28', (d) => (marks.has(d) ? 1 : undefined), add)).toBe(3);
    });
    it('N vezes por semana não tem sequência', () => {
      const r = rule({ frequency: HabitFrequency.TIMES_PER_WEEK, timesPerWeek: 3 });
      expect(habitStreak(r, '2026-11-28', () => 1, add)).toBeNull();
    });
  });
});
