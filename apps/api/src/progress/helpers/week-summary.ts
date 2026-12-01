/** Um dia de "Sua semana" (#390, Al-S1): as áreas e os indicadores do dia. */
export interface WeekDay {
  date: string;
  /** Ao menos uma área cumprida: refeição, treino, água ou passos na meta (#382). */
  active: boolean;
  /** Dia que ainda não chegou: a tela mostra vazio, não falta. */
  future: boolean;
  meal: boolean;
  workout: boolean;
  water: boolean;
  steps: boolean;
  /** Ao menos um hábito feito. */
  habit: boolean;
  /** Visita registrada em alguma academia. */
  visit: boolean;
}

export interface WeekCompare {
  activeDays: number;
  workouts: number;
  habitsDone: number;
}

/**
 * A frase-resumo da semana (Al-S1): o que melhorou em relação à anterior, sem
 * cobrança. Só frequência: nunca peso, medida ou o que a pessoa comeu, porque
 * a frase pode sair no push de domingo (tela bloqueada) e no card (#392).
 */
export function weekSummaryText(input: WeekCompare & { previous: WeekCompare }): string {
  const { activeDays, workouts, habitsDone, previous } = input;
  if (activeDays === 0 && workouts === 0 && habitsDone === 0) {
    return 'Semana nova, página em branco. Um registro já conta.';
  }
  const dias = activeDays === 1 ? '1 dia ativo' : `${activeDays} dias ativos`;
  const diff = activeDays - previous.activeDays;
  if (diff > 0) {
    return `${dias}, ${diff === 1 ? '1 a mais' : `${diff} a mais`} que na semana passada.`;
  }
  const treinoDiff = workouts - previous.workouts;
  if (treinoDiff > 0) {
    const t = treinoDiff === 1 ? '1 treino a mais' : `${treinoDiff} treinos a mais`;
    return `${dias} e ${t} que na semana passada.`;
  }
  const habitDiff = habitsDone - previous.habitsDone;
  if (habitDiff > 0) {
    return `${dias} e ${habitDiff === 1 ? '1 hábito a mais' : `${habitDiff} hábitos a mais`} que na semana passada.`;
  }
  if (diff === 0) return `${dias}, igual à semana passada. Constância é isso.`;
  return `${dias} até agora. Ainda dá para virar a semana.`;
}
