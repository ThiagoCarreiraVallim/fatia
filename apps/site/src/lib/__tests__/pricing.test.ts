import { describe, expect, it } from 'vitest';
import { brl, planPrices } from '../pricing';

describe('brl', () => {
  it('escreve centavos como real, com espaço comum depois do R$', () => {
    expect(brl(1990)).toBe('R$ 19,90');
    expect(brl(17900)).toBe('R$ 179,00');
    expect(brl(123456)).toBe('R$ 1.234,56');
  });

  it('sem centavos quando pedido e o valor é redondo', () => {
    expect(brl(17900, { round: true })).toBe('R$ 179');
    expect(brl(1490, { round: true })).toBe('R$ 14,90');
  });
});

describe('planPrices', () => {
  it('tira o desconto do anual dos dois preços, sem número escrito à mão', () => {
    const p = planPrices({
      proMonthlyCents: 1990,
      proYearlyCents: 17900,
      seatMonthlyCents: 1490,
      trialDays: 7,
    });
    expect(p.yearlyDiscountPercent).toBe(25);
    expect(p.proYearlyPerMonth).toBe('R$ 14,92');
    expect(p.proMonthly).toBe('R$ 19,90');
    expect(p.proYearly).toBe('R$ 179,00');
    expect(p.seatMonthly).toBe('R$ 14,90');
    expect(p.trialDays).toBe(7);
  });

  it('não promete desconto quando o anual não é mais barato', () => {
    const p = planPrices({
      proMonthlyCents: 1000,
      proYearlyCents: 12000,
      seatMonthlyCents: 1490,
      trialDays: 0,
    });
    expect(p.yearlyDiscountPercent).toBe(0);
  });
});
