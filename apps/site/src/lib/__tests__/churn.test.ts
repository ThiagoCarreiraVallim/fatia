import { describe, expect, it } from 'vitest';
import { churnEstimate, RECOVERED_SHARE } from '../churn';

describe('churnEstimate', () => {
  it('conta quem sai por mês e no ano, e a mensalidade que deixa de entrar', () => {
    const r = churnEstimate({
      activeStudents: 400,
      monthlyFeeCents: 12000,
      monthlyChurnPercent: 10,
    });
    expect(r.leavingPerMonth).toBe(40);
    expect(r.leavingPerYear).toBe(480);
    // 40 mensalidades de R$ 120 a menos por mês, nos 12 meses
    expect(r.lostPerYearCents).toBe(40 * 12000 * 12);
    expect(r.recoveredPerYearCents).toBe(Math.round(40 * 12000 * 12 * RECOVERED_SHARE));
  });

  it('a fração recuperada é 1 em 5', () => {
    expect(RECOVERED_SHARE).toBe(0.2);
  });

  it('arredonda as pessoas, não o dinheiro', () => {
    const r = churnEstimate({ activeStudents: 123, monthlyFeeCents: 9990, monthlyChurnPercent: 7 });
    expect(r.leavingPerMonth).toBe(9); // 8,61
    expect(r.leavingPerYear).toBe(103); // 103,32
    expect(r.lostPerYearCents).toBe(Math.round(123 * 0.07 * 9990 * 12));
  });

  it('valor fora da faixa ou vazio vira zero, sem NaN na tela', () => {
    const r = churnEstimate({
      activeStudents: Number.NaN,
      monthlyFeeCents: -5,
      monthlyChurnPercent: 250,
    });
    expect(r).toEqual({
      leavingPerMonth: 0,
      leavingPerYear: 0,
      lostPerYearCents: 0,
      recoveredPerYearCents: 0,
    });
  });

  it('a porcentagem passa de 100 só até 100', () => {
    const r = churnEstimate({ activeStudents: 10, monthlyFeeCents: 100, monthlyChurnPercent: 100 });
    expect(r.leavingPerMonth).toBe(10);
  });
});
