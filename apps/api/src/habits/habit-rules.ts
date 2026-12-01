import { BadRequestException } from '@nestjs/common';
import { HabitFrequency, HabitKind } from '@fatia/db';

/** Tetos da API (o CHECK do banco é a rede de baixo). */
export const HABIT_NAME_MAX = 60;
export const HABIT_UNIT_MAX = 20;
export const HABIT_TARGET_MAX = 10_000;
export const HABIT_VALUE_MAX = 10_000;
/** Hábitos ativos ou pendentes por pessoa: a lista do dia tem de caber na tela. */
export const HABITS_MAX = 20;

/** O que decide quando o hábito vale e quando está feito. */
export interface HabitRule {
  kind: HabitKind;
  target: number | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
}

export interface HabitInput {
  name: string;
  emoji?: string | null;
  kind: HabitKind;
  target?: number | null;
  unit?: string | null;
  frequency: HabitFrequency;
  weekdays?: number[] | null;
  timesPerWeek?: number | null;
}

export interface NormalizedHabit extends HabitRule {
  name: string;
  emoji: string | null;
  unit: string | null;
}

/** Dia da semana ISO (1 = segunda … 7 = domingo) de um `YYYY-MM-DD`. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/**
 * Confere e normaliza o hábito (criar, ou o atual com a mudança por cima). O
 * que não vale para o tipo ou a frequência é apagado: sim/não não tem meta,
 * "todo dia" não guarda dias da semana.
 */
export function normalizeHabit(input: HabitInput): NormalizedHabit {
  const name = (input.name ?? '').replace(/\p{Cc}/gu, '').trim();
  if (!name) throw new BadRequestException('Dê um nome ao hábito');
  if ([...name].length > HABIT_NAME_MAX) {
    throw new BadRequestException(`O nome vai até ${HABIT_NAME_MAX} caracteres`);
  }
  const emoji = input.emoji?.trim() ? [...input.emoji.trim()].slice(0, 8).join('') : null;
  if (!Object.values(HabitKind).includes(input.kind)) {
    throw new BadRequestException('Tipo inválido');
  }
  if (!Object.values(HabitFrequency).includes(input.frequency)) {
    throw new BadRequestException('Frequência inválida');
  }

  let target: number | null = null;
  let unit: string | null = null;
  if (input.kind !== HabitKind.BOOLEAN) {
    const t = input.target;
    if (t == null || !Number.isInteger(t) || t < 1 || t > HABIT_TARGET_MAX) {
      throw new BadRequestException(
        input.kind === HabitKind.DURATION
          ? `A meta vai de 1 a ${HABIT_TARGET_MAX} minutos`
          : `A meta vai de 1 a ${HABIT_TARGET_MAX}`,
      );
    }
    target = t;
    unit =
      input.kind === HabitKind.DURATION
        ? 'min'
        : input.unit?.trim()
          ? input.unit.trim().slice(0, HABIT_UNIT_MAX)
          : null;
  }

  let weekdays: number[] = [];
  let timesPerWeek: number | null = null;
  if (input.frequency === HabitFrequency.WEEKDAYS) {
    weekdays = [...new Set(input.weekdays ?? [])].sort((a, b) => a - b);
    if (weekdays.length === 0 || weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
      throw new BadRequestException('Escolha pelo menos um dia (1 = segunda … 7 = domingo)');
    }
  }
  if (input.frequency === HabitFrequency.TIMES_PER_WEEK) {
    const n = input.timesPerWeek;
    if (n == null || !Number.isInteger(n) || n < 1 || n > 7) {
      throw new BadRequestException('De 1 a 7 vezes por semana');
    }
    timesPerWeek = n;
  }
  return {
    name,
    emoji,
    kind: input.kind,
    target,
    unit,
    frequency: input.frequency,
    weekdays,
    timesPerWeek,
  };
}

/** O valor marcado cumpre o dia? Sim/não vale 1; número e duração, a meta. */
export function isDone(
  rule: Pick<HabitRule, 'kind' | 'target'>,
  value: number | null | undefined,
): boolean {
  if (value == null || value <= 0) return false;
  if (rule.kind === HabitKind.BOOLEAN) return true;
  return value >= (rule.target ?? 1);
}

/** O hábito conta neste dia? "N vezes por semana" vale todo dia até completar. */
export function isScheduled(
  rule: Pick<HabitRule, 'frequency' | 'weekdays'>,
  date: string,
): boolean {
  if (rule.frequency === HabitFrequency.WEEKDAYS) return rule.weekdays.includes(isoWeekday(date));
  return true;
}

export interface WeekProgress {
  /** Dias cumpridos que contam para a meta da semana. */
  done: number;
  /** A meta da semana: 7, os dias escolhidos ou as N vezes. */
  goal: number;
}

/**
 * A constância da semana de um hábito: "2 de 3". Dia feito fora dos dias
 * escolhidos não conta (a pessoa escolheu os dias), e "N vezes" para em N.
 */
export function weekProgress(
  rule: HabitRule,
  weekDates: readonly string[],
  valueOn: (date: string) => number | undefined,
): WeekProgress {
  const doneDays = weekDates.filter((d) => isScheduled(rule, d) && isDone(rule, valueOn(d))).length;
  if (rule.frequency === HabitFrequency.TIMES_PER_WEEK) {
    const goal = rule.timesPerWeek ?? 1;
    return { done: Math.min(doneDays, goal), goal };
  }
  if (rule.frequency === HabitFrequency.WEEKDAYS) {
    return { done: doneDays, goal: weekDates.filter((d) => isScheduled(rule, d)).length };
  }
  return { done: doneDays, goal: weekDates.length };
}

/**
 * Entra na lista de hoje? Os do dia sempre; "N vezes por semana" sai quando a
 * semana fecha, a não ser que tenha sido feito hoje (fica marcado na lista).
 */
export function isDueToday(
  rule: HabitRule,
  today: string,
  weekDates: readonly string[],
  valueOn: (date: string) => number | undefined,
): boolean {
  if (!isScheduled(rule, today)) return false;
  if (rule.frequency !== HabitFrequency.TIMES_PER_WEEK) return true;
  if (isDone(rule, valueOn(today))) return true;
  return weekProgress(rule, weekDates, valueOn).done < (rule.timesPerWeek ?? 1);
}

const decimal = (n: number) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 0 });

/**
 * Um valor na unidade do hábito, como a prancha escreve: minutos redondos
 * viram horas ("7 h"), ml de 1 L para cima viram litros ("2,5 L"), milhar com
 * ponto ("10.000 passos").
 */
export function amountLabel(value: number, unit: string | null): string {
  if (unit === 'min' && value >= 60 && value % 30 === 0) return `${decimal(value / 60)} h`;
  if (unit === 'ml' && value >= 1000) return `${decimal(value / 1000)} L`;
  const n = value.toLocaleString('pt-BR');
  return unit ? `${n} ${unit}` : n;
}

/** "10 min", "2,5 L", "8 copos"; nulo no sim/não. */
export function targetLabel(
  rule: Pick<HabitRule, 'kind' | 'target'> & { unit: string | null },
): string | null {
  if (rule.kind === HabitKind.BOOLEAN || rule.target == null) return null;
  return amountLabel(rule.target, rule.unit);
}

/** "todo dia", "seg, qua e sex", "3× na semana" (Al-S2). */
export function frequencyLabel(
  rule: Pick<HabitRule, 'frequency' | 'weekdays' | 'timesPerWeek'>,
): string {
  if (rule.frequency === HabitFrequency.DAILY) return 'todo dia';
  if (rule.frequency === HabitFrequency.TIMES_PER_WEEK) {
    return `${rule.timesPerWeek ?? 1}× na semana`;
  }
  const names = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  const list = rule.weekdays.map((d) => names[d - 1]!);
  if (list.length === 0) return '';
  return list.length === 1 ? list[0]! : `${list.slice(0, -1).join(', ')} e ${list.at(-1)}`;
}

/** Até quantos dias para trás a sequência de um hábito olha. */
export const HABIT_STREAK_WINDOW = 120;

/**
 * Os dias seguidos de um hábito ("13 dias", Al-S2): de hoje para trás, só nos
 * dias em que ele vale. Hoje ainda não feito não quebra (o dia não acabou).
 * "N vezes por semana" não tem sequência de dias: nulo.
 */
export function habitStreak(
  rule: HabitRule,
  today: string,
  valueOn: (date: string) => number | undefined,
  addDays: (date: string, n: number) => string,
): number | null {
  if (rule.frequency === HabitFrequency.TIMES_PER_WEEK) return null;
  let n = 0;
  for (let i = 0; i < HABIT_STREAK_WINDOW; i++) {
    const d = addDays(today, -i);
    if (!isScheduled(rule, d)) continue;
    if (isDone(rule, valueOn(d))) n += 1;
    else if (i > 0) break;
  }
  return n;
}
