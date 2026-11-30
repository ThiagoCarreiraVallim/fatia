/**
 * Preços do site (#415), sempre calculados a partir dos centavos de `site.ts`, que vêm dos mesmos
 * `BILLING_*_CENTS` que a API cobra. Nenhuma página escreve um preço à mão: a Home, Planos,
 * Academias e Profissionais mostram o mesmo valor porque leem daqui.
 */

const FORMAT = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const FORMAT_ROUND = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Centavos em real ("R$ 19,90"). O `Intl` põe um espaço não separável depois do "R$"; o site usa o
 * espaço comum, para o texto bater com o que a pessoa copia e com o que os testes leem.
 * `round` tira o ",00" só quando o valor é redondo ("R$ 179").
 */
export function brl(cents: number, opts: { round?: boolean } = {}): string {
  const value = cents / 100;
  const fmt = opts.round && Number.isInteger(value) ? FORMAT_ROUND : FORMAT;
  return fmt.format(value).replace(/\s/g, ' ');
}

export interface PriceConfig {
  proMonthlyCents: number;
  proYearlyCents: number;
  seatMonthlyCents: number;
  trialDays: number;
}

export interface PlanPrices {
  proMonthly: string;
  proYearly: string;
  /** O anual dividido por 12, para comparar com o mensal. */
  proYearlyPerMonth: string;
  /** Quanto o anual sai mais barato que 12 mensais; 0 quando não sai. */
  yearlyDiscountPercent: number;
  seatMonthly: string;
  trialDays: number;
}

export function planPrices(c: PriceConfig): PlanPrices {
  const twelve = c.proMonthlyCents * 12;
  const discount = twelve > 0 ? Math.round((1 - c.proYearlyCents / twelve) * 100) : 0;
  return {
    proMonthly: brl(c.proMonthlyCents),
    proYearly: brl(c.proYearlyCents),
    proYearlyPerMonth: brl(Math.round(c.proYearlyCents / 12)),
    yearlyDiscountPercent: Math.max(0, discount),
    seatMonthly: brl(c.seatMonthlyCents),
    trialDays: c.trialDays,
  };
}
