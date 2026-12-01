import { describe, expect, it } from 'vitest';
import { CALC_LIMITS, calcStep, calcView, proView } from '../board-state';
import { planPrices } from '../pricing';

describe('calculadora de Academias (prancha Site-Academias)', () => {
  it('começa com os números da prancha e escreve como ela', () => {
    expect(calcView({ alunos: 300, mensal: 150, evasao: 4 })).toEqual({
      alunos: '300',
      mensal: '150',
      evasao: '4',
      saem: '12',
      saemAno: '144',
      perda: '1.800',
      volta: '300',
    });
  });

  it('os botões andam no passo da prancha e param nos limites', () => {
    const s = { alunos: 300, mensal: 150, evasao: 4 };
    expect(calcStep(s, 'alunos', 1).alunos).toBe(350);
    expect(calcStep(s, 'mensal', -1).mensal).toBe(140);
    expect(calcStep(s, 'evasao', 1).evasao).toBe(5);
    expect(calcStep({ ...s, alunos: CALC_LIMITS.alunos.max }, 'alunos', 1).alunos).toBe(CALC_LIMITS.alunos.max);
    expect(calcStep({ ...s, evasao: 1 }, 'evasao', -1).evasao).toBe(1);
  });

  it('milhar com ponto, como no Brasil', () => {
    expect(calcView({ alunos: 5000, mensal: 1000, evasao: 20 }).perda).toBe('1.000.000');
  });
});

describe('preço do PRO em Planos (aba mensal e anual)', () => {
  const prices = planPrices({ proMonthlyCents: 1990, proYearlyCents: 17900, seatMonthlyCents: 1490, trialDays: 7 });

  it('mensal: o preço do mês, sem fidelidade', () => {
    expect(proView(prices, false)).toEqual({ value: 'R$ 19,90', unit: 'por mês', sub: 'sem fidelidade' });
  });

  it('anual: o anual dividido por 12, e o total à vista', () => {
    expect(proView(prices, true)).toEqual({ value: 'R$ 14,92', unit: 'por mês', sub: 'R$ 179 por ano, à vista' });
  });
});
