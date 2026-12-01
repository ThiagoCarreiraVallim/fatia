import { VisitDedupe } from '../visit-dedupe';

describe('VisitDedupe (#416, revisão #508)', () => {
  const now = new Date('2026-12-01T12:00:00Z');

  it('um IP conta uma vez por comunidade por dia', () => {
    const d = new VisitDedupe();
    expect(d.firstToday(now, '1.1.1.1', 'a')).toBe(true);
    expect(d.firstToday(now, '1.1.1.1', 'a')).toBe(false);
    expect(d.firstToday(now, '1.1.1.1', 'b')).toBe(true);
    expect(d.firstToday(new Date('2026-12-02T00:00:01Z'), '1.1.1.1', 'a')).toBe(true);
  });

  it('cheia, esquece só os mais antigos: os recentes não voltam a contar', () => {
    const d = new VisitDedupe(100);
    for (let i = 0; i < 100; i += 1) d.firstToday(now, `10.0.0.${i}`, 'a');
    // Enche: entra o 101º e saem os 5 mais antigos.
    expect(d.firstToday(now, '10.0.1.0', 'a')).toBe(true);
    const voltam = Array.from({ length: 95 }, (_, i) => d.firstToday(now, `10.0.0.${i + 5}`, 'a'));
    expect(voltam.some(Boolean)).toBe(false);
    expect(d.firstToday(now, '10.0.0.0', 'a')).toBe(true);
  });
});
