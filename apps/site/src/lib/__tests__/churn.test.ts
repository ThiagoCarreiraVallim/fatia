import { describe, expect, it } from 'vitest';
import { churnEstimate, RECOVERED_SHARE } from '../churn';

/** A conta da prancha Site-Academias: tudo por mês, e "em um ano" só para as pessoas. */
describe('churnEstimate', () => {
  it('conta quem sai por mês e no ano, e a mensalidade que sai por mês', () => {
    const r = churnEstimate({
      activeStudents: 300,
      monthlyFeeCents: 15000,
      monthlyChurnPercent: 4,
    });
    expect(r.leavingPerMonth).toBe(12);
    expect(r.leavingPerYear).toBe(144);
    expect(r.lostPerMonthCents).toBe(12 * 15000);
    // 1 em 5 dos 12 que saem: 2 alunos (arredondado) mantidos, 2 mensalidades
    expect(r.recoveredPerMonthCents).toBe(2 * 15000);
  });

  it('a fração recuperada é 1 em 5', () => {
    expect(RECOVERED_SHARE).toBe(0.2);
  });

  it('arredonda as pessoas antes de multiplicar pela mensalidade', () => {
    const r = churnEstimate({ activeStudents: 123, monthlyFeeCents: 9990, monthlyChurnPercent: 7 });
    expect(r.leavingPerMonth).toBe(9); // 8,61
    expect(r.leavingPerYear).toBe(108);
    expect(r.lostPerMonthCents).toBe(9 * 9990);
    expect(r.recoveredPerMonthCents).toBe(2 * 9990);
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
      lostPerMonthCents: 0,
      recoveredPerMonthCents: 0,
    });
  });

  it('a porcentagem passa de 100 só até 100', () => {
    const r = churnEstimate({ activeStudents: 10, monthlyFeeCents: 100, monthlyChurnPercent: 100 });
    expect(r.leavingPerMonth).toBe(10);
  });
});
