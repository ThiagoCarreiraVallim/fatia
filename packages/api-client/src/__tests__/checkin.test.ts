import { describe, expect, it } from 'vitest';
import { receptionHours } from '../checkin';

describe('recepção: por hora (#390)', () => {
  it('mostra de 6h a 22h e a hora de fora que teve visita', () => {
    const byHour = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      count: hour === 23 ? 2 : hour === 18 ? 1 : 0,
    }));
    const h = receptionHours(byHour);
    expect(h.map((x) => x.hour)).toEqual([
      6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
    ]);
    expect(h.find((x) => x.peak)?.hour).toBe(23);
  });
});
