import type { PendingExercise } from '../session-view';
import { formatDistanceIn, kgToLoad, loadUnitLabel, type LoadUnit, type UnitPrefs } from '../units';
import type {
  SessionKind,
  SummarySetLine,
  WorkoutHistory,
  WorkoutHistoryItem,
  WorkoutSessionSummary,
} from '../workout';
import { formatTrainingVolume } from '../workout-session-copy';

/**
 * Os textos do treino livre e do histórico (#381): pranchas `Al-T17b`,
 * `Al-T10`, `Al-T11` e `Al-T11b`. Um lugar só para a web e o app.
 */

type Units = Pick<UnitPrefs, 'loadUnit' | 'distanceUnit'>;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** 52.5 → "52,5"; 80 → "80". */
function trim(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
}

/** Os filtros do topo do histórico (Al-T10), com os circuitos da #380. */
export const HISTORY_FILTERS: ReadonlyArray<{ kind: SessionKind | undefined; label: string }> = [
  { kind: undefined, label: 'Tudo' },
  { kind: 'plan', label: 'Planos' },
  { kind: 'circuit', label: 'Circuitos' },
  { kind: 'free', label: 'Livres' },
];

export function sessionKindLabel(kind: SessionKind): string {
  return kind === 'plan' ? 'plano' : kind === 'circuit' ? 'circuito' : 'livre';
}

export function historyTitle(item: Pick<WorkoutHistoryItem, 'title'>): string {
  return item.title ?? 'Treino livre';
}

function cardioBits(
  cardio: NonNullable<WorkoutHistoryItem['cardio']>,
  units: Units,
  withHeart: boolean,
): string[] {
  const bits: string[] = [];
  if (cardio.distanceMeters) bits.push(formatDistanceIn(cardio.distanceMeters, units.distanceUnit));
  else if (cardio.durationSeconds) bits.push(`${Math.round(cardio.durationSeconds / 60)} min`);
  if (withHeart && cardio.avgHeartRate) bits.push(`${cardio.avgHeartRate} bpm`);
  return bits;
}

/**
 * O resumo da linha: "6 exercícios · 19 séries · 6,2 t", "Esteira · 5,1 km ·
 * 146 bpm" (só cardio) ou "5 exercícios + esteira 10 min" (força com cardio).
 */
export function historyLine(item: WorkoutHistoryItem, units: Units): string {
  if (item.circuit) return circuitHistoryLine(item.circuit);
  if (item.strengthExercises === 0 && item.cardio) {
    return [item.cardio.exerciseName, ...cardioBits(item.cardio, units, true)].join(' · ');
  }
  const strength = [
    plural(item.strengthExercises, 'exercício', 'exercícios'),
    ...(item.cardio ? [] : [plural(item.strengthSets, 'série', 'séries')]),
    ...(item.cardio || item.volumeKg <= 0
      ? []
      : [formatTrainingVolume(item.volumeKg, units.loadUnit)]),
  ].join(' · ');
  if (!item.cardio) return strength;
  const cardio = [item.cardio.exerciseName.toLowerCase(), ...cardioBits(item.cardio, units, false)];
  return `${strength} + ${cardio.join(' ')}`;
}

/** Circuito (#380, Al-T10): "4 rounds + 2 · 4 exercícios" ou "8 intervalos · 2 exercícios". */
function circuitHistoryLine(c: NonNullable<WorkoutHistoryItem['circuit']>): string {
  const exercises = plural(c.exercises, 'exercício', 'exercícios');
  if (c.intervalsCompleted != null) {
    return `${plural(c.intervalsCompleted, 'intervalo', 'intervalos')} · ${exercises}`;
  }
  const rounds = plural(c.roundsCompleted, 'round', 'rounds');
  return `${c.partialExercises > 0 ? `${rounds} + ${c.partialExercises}` : rounds} · ${exercises}`;
}

/** A coluna do dia: "ter" e "3", no fuso do aparelho. */
export function historyDay(startedAt: string): { weekday: string; day: string } {
  const d = new Date(startedAt);
  return {
    weekday: d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
    day: String(d.getDate()),
  };
}

/**
 * O mês de uma sessão, para o separador da lista ("Dezembro", ou "Novembro de
 * 2025" quando não é o ano de `now`). Sem ele, "Qua 2" vinha logo depois de
 * "Seg 30" e não dava para saber que o mês tinha virado.
 */
export function historyMonth(startedAt: string, now: Date = new Date()): string {
  const d = new Date(startedAt);
  const month = d.toLocaleDateString('pt-BR', { month: 'long' });
  const label = month.charAt(0).toUpperCase() + month.slice(1);
  return d.getFullYear() === now.getFullYear() ? label : `${label} de ${d.getFullYear()}`;
}

/** As sessões em blocos por mês, na ordem em que vieram (mais recente primeiro). */
export function groupHistoryByMonth<T extends { startedAt: string }>(
  items: T[],
  now: Date = new Date(),
): { month: string; items: T[] }[] {
  const groups: { month: string; items: T[] }[] = [];
  for (const item of items) {
    const month = historyMonth(item.startedAt, now);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }
  return groups;
}

/** Os três números do topo: sessões, duração média e volume. */
export function historyTotals(
  totals: WorkoutHistory['totals'],
  unit: LoadUnit,
): { value: string; label: string }[] {
  return [
    { value: String(totals.sessions), label: totals.sessions === 1 ? 'sessão' : 'sessões' },
    {
      value: totals.avgDurationMinutes == null ? '—' : `${totals.avgDurationMinutes}′`,
      label: 'média',
    },
    { value: formatTrainingVolume(totals.volumeKg, unit), label: 'volume' },
  ];
}

/** O título do detalhe: "Seg, 2 nov". */
export function sessionDetailTitle(startedAt: string): string {
  const d = new Date(startedAt);
  const weekday = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  const month = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${d.getDate()} ${month}`;
}

/** Sessão só de cardio (Al-T11b): o cartão de cima fala de distância, não de volume. */
export function cardioOnly(summary: Pick<WorkoutSessionSummary, 'exercises'>): boolean {
  return summary.exercises.length > 0 && summary.exercises.every((e) => e.isCardio);
}

export interface SessionHero {
  /** `strength` = cartão verde (Al-T11); `cardio` = cartão rosa (Al-T11b). */
  tone: 'strength' | 'cardio';
  label: string;
  facts: { value: string; label: string }[];
}

/**
 * O cartão de cima do detalhe de força ou cardio. O circuito (Al-T11c) tem o
 * cartão dele (`CircuitResultBlocks`): veja `sessionDetailBody`.
 */
export function sessionHero(summary: WorkoutSessionSummary, units: Units): SessionHero {
  const name = (summary.planName ?? 'Treino livre').toUpperCase();
  const duration = summary.durationMinutes == null ? '—' : `${summary.durationMinutes}′`;
  if (cardioOnly(summary)) {
    const best = summary.exercises[0]!.best;
    return {
      tone: 'cardio',
      label: `CONCLUÍDO · ${name}`,
      facts: [
        {
          value: best?.distanceMeters
            ? formatDistanceIn(best.distanceMeters, units.distanceUnit)
            : '—',
          label: 'distância',
        },
        { value: duration, label: 'duração' },
        { value: best?.avgHeartRate ? String(best.avgHeartRate) : '—', label: 'FC média' },
      ],
    };
  }
  return {
    tone: 'strength',
    label: `CONCLUÍDO · ${name}`,
    facts: [
      { value: duration, label: 'duração' },
      { value: formatTrainingVolume(summary.volumeKg, units.loadUnit), label: 'volume' },
      { value: String(summary.sets), label: 'séries' },
    ],
  };
}

/** Uma série aberta no detalhe: "52,5 kg × 10", "12 reps", "45 s", "2,4 km · 15 min". */
export function setLine(set: SummarySetLine, units: Units): string {
  if (set.distanceMeters != null) {
    const bits = [formatDistanceIn(set.distanceMeters, units.distanceUnit)];
    if (set.durationSeconds) bits.push(`${Math.round(set.durationSeconds / 60)} min`);
    return bits.join(' · ');
  }
  if (set.reps == null && set.durationSeconds != null) {
    return set.durationSeconds >= 120
      ? `${Math.round(set.durationSeconds / 60)} min`
      : `${set.durationSeconds} s`;
  }
  if (set.weightKg) {
    return `${trim(kgToLoad(set.weightKg, units.loadUnit))} ${loadUnitLabel(units.loadUnit)} × ${set.reps ?? 0}`;
  }
  return `${set.reps ?? 0} reps`;
}

/** O selo de recorde de distância do cardio: "Maior distância na esteira · antes 4,6 km". */
export function cardioRecordLine(
  record: WorkoutSessionSummary['records'][number],
  units: Units,
): { title: string; before: string | null } {
  const before = record.previous?.distanceMeters
    ? `antes ${formatDistanceIn(record.previous.distanceMeters, units.distanceUnit)}`
    : null;
  return { title: `Maior distância na ${record.exerciseName.toLowerCase()}`, before };
}

/**
 * "Repetir" (#381): a sessão com plano repete o plano; a livre começa outra
 * livre com os mesmos exercícios, que entram como escolhidos e ainda sem série.
 */
/**
 * O corpo do detalhe do histórico: o circuito (Al-T11c, com "Repetir circuito"
 * quando o circuito ainda existe), só cardio (Al-T11b) ou força (Al-T11).
 */
export type SessionDetailBody =
  | {
      kind: 'circuit';
      circuit: NonNullable<WorkoutSessionSummary['circuit']>;
      repeatPlanId: string | null;
    }
  | { kind: 'cardio' }
  | { kind: 'strength' };

export function sessionDetailBody(summary: WorkoutSessionSummary): SessionDetailBody {
  if (summary.circuit) {
    return { kind: 'circuit', circuit: summary.circuit, repeatPlanId: summary.planId };
  }
  return cardioOnly(summary) ? { kind: 'cardio' } : { kind: 'strength' };
}

/** O que o detalhe oferece ao lado do "Repetir": salvar como plano, ou ver o plano salvo. */
export type SessionPlanAction = { kind: 'save' } | { kind: 'view'; planId: string } | null;

/**
 * "Salvar como plano" só no treino livre — pelo `kind`, e não pelo `planId`:
 * apagar o plano zera o `planId`, e a sessão continua sendo de plano. Já
 * salva, a sessão leva ao plano que virou ("Ver plano"), em vez de criar outro.
 */
export function sessionPlanAction(summary: WorkoutSessionSummary): SessionPlanAction {
  // Circuito não vira plano de força (#380), nem num resumo antigo sem `kind`.
  if (summary.circuit) return null;
  const kind = summary.kind ?? (summary.planId ? 'plan' : 'free');
  if (kind !== 'free') return null;
  return summary.savedPlanId ? { kind: 'view', planId: summary.savedPlanId } : { kind: 'save' };
}

export function repeatPlanOf(summary: WorkoutSessionSummary): {
  planId: string | null;
  pending: PendingExercise[];
} {
  if (summary.planId) return { planId: summary.planId, pending: [] };
  return {
    planId: null,
    pending: summary.exercises.map((e) => ({
      id: e.exerciseId,
      name: e.exerciseName,
      muscleGroup: e.muscleGroup,
    })),
  };
}

/** O botão do Treino livre: "Iniciar treino · 2 exercícios". */
export function freeStartLabel(count: number): string {
  if (count === 0) return 'Iniciar treino';
  return `Iniciar treino · ${plural(count, 'exercício', 'exercícios')}`;
}

/**
 * O Treino livre somando exercícios (Al-T17b): na ordem, sem repetir, com o
 * aviso do que entrou (nulo quando nada era novo).
 */
export function addToFreeWorkout<T extends { id: number; name: string }>(
  picked: readonly T[],
  incoming: readonly T[],
): { picked: T[]; message: string | null } {
  const chosen = new Set(picked.map((e) => e.id));
  const fresh = incoming.filter((e) => !chosen.has(e.id) && chosen.add(e.id));
  if (fresh.length === 0) return { picked: [...picked], message: null };
  return {
    picked: [...picked, ...fresh],
    message: fresh.length === 1 ? `${fresh[0]!.name} adicionado` : `${fresh.length} adicionados`,
  };
}

/**
 * Os sugeridos do Treino livre (Al-T17b): os favoritos primeiro, depois os
 * exercícios dos planos da pessoa (um de cada plano por vez, para variar os
 * grupos), depois o resto da busca sem termo. Sem os já escolhidos e sem repetir.
 */
export function freeSuggestions<T extends { id: number; favorite?: boolean }>(
  results: readonly T[] | undefined,
  picked: readonly { id: number }[],
  max: number,
  plans: readonly { exercises: readonly { exercise: T }[] }[] = [],
): T[] {
  const seen = new Set(picked.map((e) => e.id));
  const out: T[] = [];
  const take = (e: T) => {
    if (out.length < max && !seen.has(e.id)) {
      seen.add(e.id);
      out.push(e);
    }
  };
  const all = results ?? [];
  all.filter((e) => e.favorite).forEach(take);
  const longest = Math.max(0, ...plans.map((p) => p.exercises.length));
  for (let i = 0; i < longest; i++) {
    for (const plan of plans) {
      const row = plan.exercises[i];
      if (row) take(row.exercise);
    }
  }
  all.forEach(take);
  return out;
}
