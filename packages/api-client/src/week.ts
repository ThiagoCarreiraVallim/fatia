import { apiFetch } from './http';

/**
 * "Sua semana" (#390, Al-S1): `GET /dashboard/week`. Os dias ativos seguem a
 * regra única da sequência (#382): refeição, treino, água ou passos na meta.
 */

export interface WeekDay {
  date: string;
  active: boolean;
  future: boolean;
  meal: boolean;
  workout: boolean;
  water: boolean;
  steps: boolean;
  habit: boolean;
  visit: boolean;
}

export interface WeekSummary {
  weekStart: string;
  weekEnd: string;
  activeDays: number;
  totalDays: number;
  days: WeekDay[];
  previous: {
    weekStart: string;
    weekEnd: string;
    activeDays: number;
    workouts: number;
    habitsDone: number;
  };
  habits: {
    done: number;
    goal: number;
    items: { id: string; name: string; emoji: string | null; done: number; goal: number }[];
  };
  visits: { count: number };
  summary: string;
  nutrition: { avgKcal: number; avgProteinG: number; daysOnTrack: number };
  workouts: {
    completed: number;
    target: number;
    sessions: { date: string; planName: string | null; volumeKg: number }[];
  };
  cardio: { sessionCount: number; totalDurationSeconds: number; totalDistanceMeters: number };
  steps: {
    totalSteps: number;
    avgDaily: number;
    daysWithGoalReached: number;
    target: number | null;
  };
  weight: { startKg: number | null; currentKg: number | null; deltaKg: number | null };
}

export const weekApi = {
  get: () => apiFetch<WeekSummary>('/api/dashboard/week'),
};

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "24 a 30 nov", "28 nov a 4 dez". */
export function weekRangeLabel(from: string, to: string): string {
  const [, m1, d1] = from.split('-').map(Number);
  const [, m2, d2] = to.split('-').map(Number);
  return m1 === m2
    ? `${d1} a ${d2} ${MONTHS[m2! - 1]}`
    : `${d1} ${MONTHS[m1! - 1]} a ${d2} ${MONTHS[m2! - 1]}`;
}

/** A letra do dia na faixa (segunda primeiro). */
export function weekdayLetter(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'][dow]!;
}

export type WeekTheme = 'workout' | 'meal' | 'water' | 'steps' | 'habit' | 'visit';

export interface WeekThemeRow {
  key: WeekTheme;
  label: string;
  /** Dias do tema na semana. */
  days: number;
  /** "3 treinos · 1 a mais que na semana passada", sem número de corpo. */
  detail: string;
  /** Os 7 dias: marcado ou não (nulo = dia que não chegou). */
  marks: (boolean | null)[];
}

/**
 * As linhas por tema (Al-S1): treino, alimentação, água, passos, hábitos e
 * visitas. Só frequência: nunca peso, kcal ou o que a pessoa comeu.
 */
export function weekThemes(w: WeekSummary): WeekThemeRow[] {
  const mark = (k: keyof Pick<WeekDay, WeekTheme>) => w.days.map((d) => (d.future ? null : d[k]));
  const count = (k: keyof Pick<WeekDay, WeekTheme>) => w.days.filter((d) => d[k]).length;
  const diffText = (now: number, before: number, unit: [string, string]) => {
    const diff = now - before;
    if (diff === 0) return 'igual à semana passada';
    const n = Math.abs(diff);
    return `${n} ${n === 1 ? unit[0] : unit[1]} a ${diff > 0 ? 'mais' : 'menos'} que na semana passada`;
  };
  const rows: WeekThemeRow[] = [
    {
      key: 'workout',
      label: 'Treino',
      days: count('workout'),
      detail: `${w.workouts.completed} ${w.workouts.completed === 1 ? 'treino' : 'treinos'}${
        w.workouts.target ? ` de ${w.workouts.target}` : ''
      } · ${diffText(w.workouts.completed, w.previous.workouts, ['treino', 'treinos'])}`,
      marks: mark('workout'),
    },
    {
      key: 'meal',
      label: 'Alimentação',
      days: count('meal'),
      detail: `${count('meal')} ${count('meal') === 1 ? 'dia' : 'dias'} com refeição registrada`,
      marks: mark('meal'),
    },
    {
      key: 'water',
      label: 'Água',
      days: count('water'),
      detail: `${count('water')} ${count('water') === 1 ? 'dia' : 'dias'} na meta`,
      marks: mark('water'),
    },
    {
      key: 'steps',
      label: 'Passos',
      days: count('steps'),
      detail: `${count('steps')} ${count('steps') === 1 ? 'dia' : 'dias'} na meta`,
      marks: mark('steps'),
    },
  ];
  if (w.habits.goal > 0) {
    rows.push({
      key: 'habit',
      label: 'Hábitos',
      days: count('habit'),
      detail: `${w.habits.done} de ${w.habits.goal} na semana`,
      marks: mark('habit'),
    });
  }
  if (w.visits.count > 0) {
    rows.push({
      key: 'visit',
      label: 'Academia',
      days: w.visits.count,
      detail: `${w.visits.count} ${w.visits.count === 1 ? 'visita' : 'visitas'}`,
      marks: mark('visit'),
    });
  }
  return rows;
}

/**
 * O card para o Instagram (Al-S6) é da #392: até lá o botão aparece desligado.
 * Ligar aqui quando a tela existir.
 */
export const WEEK_CARD_ENABLED = false;

/** "4/7 dias ativos". */
export function activeDaysLabel(w: Pick<WeekSummary, 'activeDays' | 'totalDays'>): string {
  return `${w.activeDays}/${w.totalDays} dias ativos`;
}

export interface WeekStripDay {
  date: string;
  letter: string;
  day: number;
  active: boolean;
  future: boolean;
  today: boolean;
}

/**
 * Hoje é o último dia que já chegou, no fuso da pessoa (o da API, que marca o
 * `future`), e não a data do aparelho.
 */
export function weekToday(w: Pick<WeekSummary, 'days'>): string | null {
  return w.days.filter((d) => !d.future).at(-1)?.date ?? null;
}

/** A faixa dos 7 dias, segunda primeiro (a ordem da API). */
export function weekStrip(w: Pick<WeekSummary, 'days'>, today: string | null): WeekStripDay[] {
  return w.days.map((d) => ({
    date: d.date,
    letter: weekdayLetter(d.date),
    day: Number(d.date.slice(8, 10)),
    active: d.active,
    future: d.future,
    today: d.date === today,
  }));
}

/** "1 dia ativo a mais que na semana passada". */
export function previousWeekLine(w: Pick<WeekSummary, 'activeDays' | 'previous'>): string {
  const diff = w.activeDays - w.previous.activeDays;
  if (diff === 0) return 'Igual à semana passada';
  const n = Math.abs(diff);
  return `${n} ${n === 1 ? 'dia ativo' : 'dias ativos'} a ${diff > 0 ? 'mais' : 'menos'} que na semana passada`;
}

/**
 * O botão do card para o Instagram (Al-S6). O card é da #392: até lá o botão
 * aparece desligado, com "em breve" (`WEEK_CARD_ENABLED` no api-client).
 */
export function weekCardAction(enabled: boolean = WEEK_CARD_ENABLED): {
  label: string;
  disabled: boolean;
  caption: string | null;
} {
  return {
    label: 'Criar card para o Instagram',
    disabled: !enabled,
    caption: enabled ? null : 'em breve',
  };
}
