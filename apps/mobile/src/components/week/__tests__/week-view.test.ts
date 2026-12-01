import { describe, expect, it } from 'vitest';
import type { WeekDay, WeekSummary } from '@fatia/api-client';
import {
  activeDaysLabel,
  previousWeekLine,
  THEME_VISUAL,
  weekCardAction,
  weekStrip,
  weekToday,
} from '../week-view';

/** "Sua semana" no app (Al-S1): a faixa dos 7 dias, o contador e o botão do card. */
const day = (date: string, over: Partial<WeekDay> = {}): WeekDay => ({
  date,
  active: false,
  future: false,
  meal: false,
  workout: false,
  water: false,
  steps: false,
  habit: false,
  visit: false,
  ...over,
});

// Segunda 23 a domingo 29 de novembro de 2026.
const DATES = [
  '2026-11-23',
  '2026-11-24',
  '2026-11-25',
  '2026-11-26',
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
];

function week(over: Partial<WeekSummary> = {}): WeekSummary {
  return {
    weekStart: DATES[0]!,
    weekEnd: DATES[6]!,
    isCurrent: true,
    streak: 3,
    activeDays: 4,
    totalDays: 7,
    days: DATES.map((d, i) => day(d, { active: i < 4, future: i > 5, workout: i === 1 })),
    previous: {
      weekStart: '2026-11-16',
      weekEnd: '2026-11-22',
      activeDays: 3,
      workouts: 2,
      habitsDone: 4,
      daysOnTrack: 1,
    },
    habits: { done: 0, goal: 0, items: [] },
    visits: { count: 0 },
    summary: 'Uma semana constante.',
    nutrition: { avgKcal: 1800, avgProteinG: 120, daysOnTrack: 3 },
    workouts: { completed: 2, target: 3, sessions: [] },
    cardio: { sessionCount: 0, totalDurationSeconds: 0, totalDistanceMeters: 0 },
    steps: { totalSteps: 0, avgDaily: 0, daysWithGoalReached: 0, target: null },
    weight: { startKg: 80, currentKg: 79, deltaKg: -1 },
    ...over,
  };
}

describe('activeDaysLabel', () => {
  it('é "n/7 dias ativos"', () => {
    expect(activeDaysLabel(week())).toBe('4/7 dias ativos');
  });
});

describe('weekStrip', () => {
  it('sete dias, segunda primeiro, com a letra, o número e o ativo', () => {
    const s = weekStrip(week(), '2026-11-28');
    expect(s).toHaveLength(7);
    expect(s.map((d) => d.letter).join('')).toBe('STQQSSD');
    expect(s[0]).toMatchObject({ date: '2026-11-23', day: 23, active: true, today: false });
    expect(s[5]).toMatchObject({ day: 28, active: false, future: false, today: true });
    expect(s[6]).toMatchObject({ future: true, today: false });
  });

  it('hoje é o último dia que já chegou no fuso da API', () => {
    expect(weekToday(week())).toBe('2026-11-28');
  });
});

describe('previousWeekLine', () => {
  it('compara os dias ativos com a semana passada', () => {
    expect(previousWeekLine(week())).toBe('1 dia ativo a mais que na semana passada');
    expect(previousWeekLine(week({ activeDays: 3 }))).toBe('Igual à semana passada');
    expect(previousWeekLine(week({ activeDays: 1 }))).toBe(
      '2 dias ativos a menos que na semana passada',
    );
  });
});

describe('weekCardAction (o card é da #392)', () => {
  it('desligado, o botão aparece desabilitado com "em breve"', () => {
    expect(weekCardAction(false)).toEqual({
      label: 'Criar card para o Instagram',
      disabled: true,
      caption: 'em breve',
    });
  });

  it('ligado, sem legenda', () => {
    expect(weekCardAction(true)).toEqual({
      label: 'Criar card para o Instagram',
      disabled: false,
      caption: null,
    });
  });
});

describe('THEME_VISUAL', () => {
  it('todo tema tem ícone e tom', () => {
    for (const k of ['workout', 'meal', 'water', 'steps', 'habit', 'visit'] as const) {
      expect(THEME_VISUAL[k].icon).toBeTruthy();
      expect(THEME_VISUAL[k].tone).toBeTruthy();
    }
  });
});
