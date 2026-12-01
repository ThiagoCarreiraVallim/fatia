/**
 * Calculadora de evasão da página Academias (#415), com a conta da prancha Site-Academias:
 *
 * - saem por mês = alunos ativos × % que sai, arredondado para pessoas inteiras;
 * - em um ano = 12 vezes isso;
 * - receita que sai por mês = quem sai × mensalidade;
 * - se o Fatia mantiver 1 em 5 de quem sairia, volta essa fração em mensalidades por mês.
 *
 * Não supõe aluno novo entrando nem reajuste, e a página diz que é uma conta ilustrativa. A conta
 * da #344 ("quantos alunos para o Fatia se pagar") ficou de fora, como a issue recomenda.
 */

export const RECOVERED_SHARE = 0.2;

export interface ChurnInput {
  activeStudents: number;
  monthlyFeeCents: number;
  /** De 0 a 100. */
  monthlyChurnPercent: number;
}

export interface ChurnEstimate {
  leavingPerMonth: number;
  leavingPerYear: number;
  lostPerMonthCents: number;
  recoveredPerMonthCents: number;
}

/** Número válido e dentro da faixa; o resto vira 0 (campo vazio não mostra "NaN"). */
function within(v: number, max: number): number {
  if (!Number.isFinite(v) || v < 0) return 0;
  return Math.min(v, max);
}

export function churnEstimate(input: ChurnInput): ChurnEstimate {
  const students = within(input.activeStudents, 1_000_000);
  const fee = within(input.monthlyFeeCents, 100_000_000);
  const rate = within(input.monthlyChurnPercent, 100) / 100;

  const perMonth = Math.round(students * rate);
  return {
    leavingPerMonth: perMonth,
    leavingPerYear: perMonth * 12,
    lostPerMonthCents: Math.round(perMonth * fee),
    recoveredPerMonthCents: Math.round(Math.round(perMonth * RECOVERED_SHARE) * fee),
  };
}
