import { describe, expect, it } from 'vitest';
import { emptyTrainingWeek, followTodayWeek } from '../training-week';

/** A faixa da semana arrastável (#542, o #479 do app), com os mesmos casos do app. */

describe('semana arrastada enquanto carrega', () => {
  it('os sete dias da segunda dada, sem treino, com o hoje marcado', () => {
    const week = emptyTrainingWeek('2026-11-23', '2026-11-25');
    expect(week.start).toBe('2026-11-23');
    expect(week.days.map((d) => d.date)).toEqual([
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ]);
    expect(week.days.filter((d) => d.today).map((d) => d.date)).toEqual(['2026-11-25']);
    expect(week.days.some((d) => d.trained || d.active)).toBe(false);
    expect(week.done).toBe(0);
    expect(week.target).toBeNull();
  });
});

describe('a virada do dia com a aba aberta', () => {
  it('a semana de hoje segue o novo hoje, mesmo trocando de semana', () => {
    expect(followTodayWeek('2026-11-29', '2026-11-29', '2026-11-30')).toBe('2026-11-30');
    expect(followTodayWeek('2026-11-25', '2026-11-25', '2026-11-26')).toBe('2026-11-26');
  });

  it('o mesmo dia da semana de hoje ainda conta (voltou dias depois)', () => {
    expect(followTodayWeek('2026-11-27', '2026-11-25', '2026-12-02')).toBe('2026-12-02');
  });

  it('quem foi para outra semana continua nela', () => {
    expect(followTodayWeek('2026-11-18', '2026-11-25', '2026-11-26')).toBe('2026-11-18');
  });
});
