import { describe, expect, it } from 'vitest';
import { calendar, weekInset } from '../surfaces';

describe('faixa da semana', () => {
  it('preserva sete áreas de 44 em 320 e a margem do conteúdo quando há espaço', () => {
    for (const width of [320, 344, 360, 390, 768]) {
      expect((width - 2 * weekInset(width, 20)) / 7).toBeGreaterThanOrEqual(44);
    }
    expect(weekInset(390, 20)).toBe(20);
    expect(weekInset(280, 20)).toBe(0);
    expect(weekInset(320, 0)).toBe(0);
    expect(calendar.diameter).toBeLessThan(calendar.target);
  });
});
