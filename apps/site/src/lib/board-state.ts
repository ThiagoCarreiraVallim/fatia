import { churnEstimate } from './churn';
import type { PlanPrices } from './pricing';

/**
 * O estado das partes que mexem nas pranchas do site (#415), igual ao script `x-dc` delas, para o
 * script da página e os testes usarem a mesma conta.
 */

export interface CalcState {
  alunos: number;
  /** Mensalidade em reais inteiros. */
  mensal: number;
  /** Porcentagem que sai por mês. */
  evasao: number;
}

/** Passo e limites dos botões − e + da calculadora, os da prancha Site-Academias. */
export const CALC_LIMITS = {
  alunos: { step: 50, min: 50, max: 5000 },
  mensal: { step: 10, min: 50, max: 1000 },
  evasao: { step: 1, min: 1, max: 20 },
} as const;

export const CALC_START: CalcState = { alunos: 300, mensal: 150, evasao: 4 };

export function calcStep(s: CalcState, key: keyof CalcState, dir: 1 | -1): CalcState {
  const l = CALC_LIMITS[key];
  return { ...s, [key]: Math.max(l.min, Math.min(l.max, s[key] + dir * l.step)) };
}

const int = (n: number) => n.toLocaleString('pt-BR');

/** Os textos da calculadora, como a prancha escreve (o "R$" e o "%" ficam na página). */
export function calcView(s: CalcState) {
  const r = churnEstimate({ activeStudents: s.alunos, monthlyFeeCents: s.mensal * 100, monthlyChurnPercent: s.evasao });
  return {
    alunos: int(s.alunos),
    mensal: int(s.mensal),
    evasao: String(s.evasao),
    saem: int(r.leavingPerMonth),
    saemAno: int(r.leavingPerYear),
    perda: int(Math.round(r.lostPerMonthCents / 100)),
    volta: int(Math.round(r.recoveredPerMonthCents / 100)),
  };
}

/** O cartão do PRO em Planos, na aba mensal ou anual. */
export function proView(prices: PlanPrices, yearly: boolean) {
  return yearly
    ? { value: prices.proYearlyPerMonth, unit: 'por mês', sub: `${prices.proYearly.replace(/,00$/, '')} por ano, à vista` }
    : { value: prices.proMonthly, unit: 'por mês', sub: 'sem fidelidade' };
}
