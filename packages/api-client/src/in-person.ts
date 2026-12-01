import { apiFetch } from './http';

/**
 * Sessão presencial (#414, Pn-32 a 32e). A equipe conduz o treino da aluna no
 * próprio celular; nada entra no histórico dela sem o aceite daquela sessão.
 */
export type InPersonStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'SAVED' | 'CANCELED';

export interface InPersonPlanOption {
  id: string;
  name: string;
  exercises: number;
  nextSessionNumber: number;
}

export interface InPersonExercise {
  exerciseId: number;
  name: string;
  targetSets: number;
  targetReps: string;
  restSeconds: number | null;
  startLoadKg: number | null;
  notes: string | null;
  tip: string | null;
  lastWeightKg: number | null;
  lastReps: number | null;
}

export interface InPersonSet {
  key: string;
  exerciseId: number;
  weightKg: number | null;
  reps: number;
  at: string;
}

export interface InPersonSession {
  id: string;
  status: InPersonStatus;
  studentName: string;
  professionalName: string;
  planName: string | null;
  sessionNumber: number | null;
  startedAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  workoutSessionId: string | null;
  exercises: InPersonExercise[];
  sets: InPersonSet[];
}

export interface InPersonRequest {
  id: string;
  status: InPersonStatus;
  professionalName: string;
  groupName: string;
  planName: string | null;
  sessionNumber: number | null;
  expiresAt: string;
  acceptedAt: string | null;
}

export interface InPersonFinish {
  workoutSessionId: string;
  acceptedAt: string;
  durationMinutes: number;
  exercises: number;
  sets: number;
  records: Array<{ exerciseId: number; name: string; weightKg: number; reps: number }>;
}

const base = (membershipId: string) =>
  `/api/professional/students/${encodeURIComponent(membershipId)}`;
const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/** Lado da equipe: sempre pelo `membershipId` da aluna (a porta única confere o vínculo). */
export const inPersonApi = {
  plans: (membershipId: string) =>
    apiFetch<InPersonPlanOption[]>(`${base(membershipId)}/in-person/plans`),
  start: (membershipId: string, planId: string) =>
    apiFetch<InPersonSession>(`${base(membershipId)}/sessions`, post({ planId })),
  get: (membershipId: string, id: string) =>
    apiFetch<InPersonSession>(`${base(membershipId)}/sessions/${id}`),
  remind: (membershipId: string, id: string) =>
    apiFetch<{ reminded: boolean }>(`${base(membershipId)}/sessions/${id}/remind`, post()),
  saveSet: (
    membershipId: string,
    id: string,
    set: { key: string; exerciseId: number; weightKg: number | null; reps: number },
  ) => apiFetch<InPersonSession>(`${base(membershipId)}/sessions/${id}/sets`, post(set)),
  deleteSet: (membershipId: string, id: string, key: string) =>
    apiFetch<InPersonSession>(
      `${base(membershipId)}/sessions/${id}/sets/${encodeURIComponent(key)}`,
      { method: 'DELETE' },
    ),
  finish: (membershipId: string, id: string, note?: string) =>
    apiFetch<InPersonFinish>(
      `${base(membershipId)}/sessions/${id}/finish`,
      post(note ? { note } : {}),
    ),
  cancel: (membershipId: string, id: string) =>
    apiFetch<{ canceled: boolean }>(`${base(membershipId)}/sessions/${id}`, { method: 'DELETE' }),
};

/** Lado da aluna: o pedido de aceite (Pn-32b). */
export const inPersonRequestsApi = {
  pending: () => apiFetch<InPersonRequest[]>('/api/in-person-sessions/pending'),
  get: (id: string) => apiFetch<InPersonRequest>(`/api/in-person-sessions/${id}`),
  accept: (id: string) => apiFetch<InPersonRequest>(`/api/in-person-sessions/${id}/accept`, post()),
  decline: (id: string) =>
    apiFetch<InPersonRequest>(`/api/in-person-sessions/${id}/decline`, post()),
};

/** "Inferior v2 · sessão 2 · com Helena" (Pn-32). */
export function inPersonSubtitle(s: {
  planName: string | null;
  sessionNumber: number | null;
  professionalName: string;
}): string {
  return [
    s.planName ?? 'Treino livre',
    s.sessionNumber ? `sessão ${s.sessionNumber}` : null,
    `com ${s.professionalName}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** O exercício atual: o primeiro que ainda não tem todas as séries do plano. */
export function currentExerciseIndex(s: Pick<InPersonSession, 'exercises' | 'sets'>): number {
  const i = s.exercises.findIndex(
    (e) => s.sets.filter((x) => x.exerciseId === e.exerciseId).length < e.targetSets,
  );
  return i < 0 ? Math.max(0, s.exercises.length - 1) : i;
}

/** "23:41" do relógio da sessão (minutos e segundos; horas quando passa de 60 min). */
export function sessionClockLabel(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Os modos do timer de aula (Pn-32c). */
export type ClassTimerMode = 'rest' | 'amrap' | 'emom' | 'tabata' | 'fortime';

export const CLASS_TIMER_MODES: { key: ClassTimerMode; label: string }[] = [
  { key: 'rest', label: 'Descanso' },
  { key: 'amrap', label: 'AMRAP' },
  { key: 'emom', label: 'EMOM' },
  { key: 'tabata', label: 'Tabata' },
  { key: 'fortime', label: 'For Time' },
];

export interface ClassTimerConfig {
  /** Descanso: segundos; AMRAP: total; EMOM: minutos; Tabata: rounds. */
  restSeconds: number;
  amrapSeconds: number;
  emomMinutes: number;
  tabataRounds: number;
  /** Tabata: 20 s forte, 10 s descanso. */
  workSeconds: number;
  offSeconds: number;
}

export const DEFAULT_CLASS_TIMER: ClassTimerConfig = {
  restSeconds: 90,
  amrapSeconds: 10 * 60,
  emomMinutes: 10,
  tabataRounds: 8,
  workSeconds: 20,
  offSeconds: 10,
};

export interface ClassTimerState {
  /** O número grande. */
  display: string;
  /** Acima do número: "Descanso", "Minuto 4 de 10", "Forte", "Descanso". */
  label: string;
  /** Abaixo: "restam", "no minuto", "correndo". */
  caption: string;
  /** 0..1 do anel. */
  progress: number;
  done: boolean;
}

/**
 * O estado do timer de aula num instante (Pn-32c): puro, a tela só passa os
 * segundos corridos (sem contar a pausa).
 */
export function classTimerState(
  mode: ClassTimerMode,
  elapsed: number,
  c: ClassTimerConfig = DEFAULT_CLASS_TIMER,
): ClassTimerState {
  const e = Math.max(0, Math.floor(elapsed));
  if (mode === 'fortime') {
    return {
      display: sessionClockLabel(e),
      label: 'For Time',
      caption: 'correndo',
      progress: 0,
      done: false,
    };
  }
  if (mode === 'rest' || mode === 'amrap') {
    const total = mode === 'rest' ? c.restSeconds : c.amrapSeconds;
    const left = Math.max(0, total - e);
    const label =
      mode === 'rest'
        ? 'Descanso'
        : `Minuto ${Math.min(Math.floor(e / 60) + 1, Math.ceil(total / 60))} de ${Math.ceil(total / 60)}`;
    return {
      display: sessionClockLabel(left),
      label,
      caption: left === 0 ? 'acabou' : 'restam',
      progress: total ? Math.min(1, e / total) : 1,
      done: left === 0,
    };
  }
  if (mode === 'emom') {
    const total = c.emomMinutes * 60;
    const done = e >= total;
    const minute = Math.min(Math.floor(e / 60) + 1, c.emomMinutes);
    const left = done ? 0 : 60 - (e % 60);
    return {
      display: sessionClockLabel(left),
      label: `Minuto ${minute} de ${c.emomMinutes}`,
      caption: done ? 'acabou' : 'no minuto',
      progress: Math.min(1, e / total),
      done,
    };
  }
  // Tabata / intervalado: forte e descanso, por rounds.
  const cycle = c.workSeconds + c.offSeconds;
  const total = cycle * c.tabataRounds;
  if (e >= total) {
    return {
      display: '00:00',
      label: `Round ${c.tabataRounds} de ${c.tabataRounds}`,
      caption: 'acabou',
      progress: 1,
      done: true,
    };
  }
  const round = Math.floor(e / cycle) + 1;
  const inCycle = e % cycle;
  const working = inCycle < c.workSeconds;
  const left = working ? c.workSeconds - inCycle : cycle - inCycle;
  return {
    display: sessionClockLabel(left),
    label: `${working ? 'Forte' : 'Descanso'} · round ${round} de ${c.tabataRounds}`,
    caption: 'restam',
    progress: e / total,
    done: false,
  };
}
