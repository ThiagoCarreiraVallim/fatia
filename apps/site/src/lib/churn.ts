/**
 * Calculadora de evasão da página Academias (#415, prancha Site-Academias).
 *
 * A conta é a da prancha, de propósito simples para o dono conferir de cabeça: cada aluno que sai
 * é uma mensalidade a menos por mês, nos 12 meses do ano. Não supõe aluno novo entrando nem
 * reajuste. A fração que o Fatia ajudaria a manter é fixa em 1 em 5 (a da prancha) e a página diz
 * que é uma suposição. A conta da #344 ("quantos alunos para o Fatia se pagar") ficou de fora,
 * como a issue recomenda.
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
  lostPerYearCents: number;
  recoveredPerYearCents: number;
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

  const perMonth = students * rate;
  const lostPerYear = perMonth * fee * 12;
  return {
    leavingPerMonth: Math.round(perMonth),
    leavingPerYear: Math.round(perMonth * 12),
    lostPerYearCents: Math.round(lostPerYear),
    recoveredPerYearCents: Math.round(lostPerYear * RECOVERED_SHARE),
  };
}
