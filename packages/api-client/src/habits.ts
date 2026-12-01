import { apiFetch } from './http';
import { clockLabel, clockMinute, stepClock } from './reminders';

/**
 * Hábitos (#390, Al-S2, S2b, S2c, S2d e Pn-34), comuns à web, ao app e ao
 * painel. A API confere tudo de novo (`normalizeHabit`); aqui ficam os tipos,
 * as chamadas e os textos que as três telas repetem.
 */

export type HabitKind = 'BOOLEAN' | 'COUNT' | 'DURATION';
export type HabitFrequency = 'DAILY' | 'WEEKDAYS' | 'TIMES_PER_WEEK';
export type HabitStatus = 'PENDING' | 'ACTIVE' | 'DECLINED' | 'ARCHIVED';

export interface Habit {
  id: string;
  name: string;
  emoji: string | null;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
  status: HabitStatus;
  targetLabel: string | null;
  frequencyLabel: string;
  libraryKey: string | null;
  /** Quem da equipe mandou: "Da Helena". */
  from: { name: string; community: string | null } | null;
  reminder: { id: string; time: string; enabled: boolean } | null;
  suggestedReminderTime: string | null;
  today: { date: string; value: number; done: boolean; due: boolean };
  week: { done: number; goal: number };
  /** Dias seguidos; nulo no "N vezes por semana". */
  streak: number | null;
  /** "12/20 min"; nulo no sim/não. */
  progressLabel: string | null;
}

export interface HabitsToday {
  date: string;
  weekStart: string;
  items: Habit[];
  pending: Habit[];
  done: number;
  due: number;
  message: string;
}

export interface LibraryHabit {
  key: string;
  name: string;
  emoji: string;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
  reminderMinute: number | null;
}

export interface HabitInput {
  name: string;
  emoji?: string | null;
  kind: HabitKind;
  target?: number | null;
  unit?: string | null;
  frequency: HabitFrequency;
  weekdays?: number[];
  timesPerWeek?: number | null;
  /** "hh:mm"; nulo tira o lembrete. */
  reminderTime?: string | null;
  libraryKey?: string | null;
}

/** Os mesmos limites da API (`habit-rules.ts`). */
export const HABIT_LIMITS = { name: 60, unit: 20, target: 10_000, max: 20 } as const;

/** O tipo como a Al-S2b e a Pn-34b escrevem. */
export const HABIT_KIND_OPTIONS: { value: HabitKind; label: string; hint: string }[] = [
  { value: 'BOOLEAN', label: 'Feito', hint: 'Marca sim ou não, em um toque.' },
  { value: 'COUNT', label: 'Meta numérica', hint: 'Ex.: 2,5 L de água, 10 mil passos.' },
  { value: 'DURATION', label: 'Duração', hint: 'Ex.: 10 min, 7 h de sono.' },
];

/**
 * "Diário" e "Semanal · 3×" da prancha, mais "Dias da semana", que a issue
 * pede (ex.: seg, qua e sex).
 */
export const HABIT_FREQUENCY_OPTIONS: { value: HabitFrequency; label: string }[] = [
  { value: 'DAILY', label: 'Diário' },
  { value: 'WEEKDAYS', label: 'Dias da semana' },
  { value: 'TIMES_PER_WEEK', label: 'Semanal' },
];

/** O selo do tipo na lista do aluno (Al-S2). */
export function habitKindChip(h: Pick<Habit, 'kind' | 'frequency'>): string {
  if (h.frequency === 'TIMES_PER_WEEK') return 'frequência';
  return h.kind === 'BOOLEAN' ? 'sim ou não' : 'quantidade';
}

/** O selo do tipo no painel (Pn-34). */
export function habitKindLabel(kind: HabitKind): string {
  return kind === 'BOOLEAN' ? 'feito' : kind === 'COUNT' ? 'meta numérica' : 'duração';
}

/**
 * A linha de baixo de cada hábito (Al-S2): "todo dia", "12/20 min",
 * "3× na semana · 2/3".
 */
export function habitSubline(
  h: Pick<Habit, 'frequency' | 'frequencyLabel' | 'progressLabel' | 'week'>,
): string {
  if (h.frequency === 'TIMES_PER_WEEK')
    return `${h.frequencyLabel} · ${h.week.done}/${h.week.goal}`;
  return h.progressLabel ?? h.frequencyLabel;
}

/** "13 dias" à direita da linha; nada sem sequência. */
export function habitStreakLabel(h: Pick<Habit, 'streak'>): string | null {
  if (!h.streak) return null;
  return h.streak === 1 ? '1 dia' : `${h.streak} dias`;
}

/** O passo do − e + da meta: 5 min, 250 ml, mil passos, ou 1. */
export function habitTargetStep(kind: HabitKind, unit: string | null): number {
  if (kind === 'DURATION') return 5;
  if (unit === 'ml') return 250;
  if (unit === 'passos') return 1000;
  return 1;
}

/** A meta como o stepper mostra: "10 min", "7 h", "2,5 L". */
export function habitAmountLabel(value: number, unit: string | null): string {
  const dec = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (unit === 'min' && value >= 60 && value % 30 === 0) return `${dec(value / 60)} h`;
  if (unit === 'ml' && value >= 1000) return `${dec(value / 1000)} L`;
  const n = value.toLocaleString('pt-BR');
  return unit ? `${n} ${unit}` : n;
}

/** Segunda primeiro, como a API (ISO 1..7). */
export const WEEKDAY_SHORT: { value: number; label: string }[] = [
  { value: 1, label: 'S' },
  { value: 2, label: 'T' },
  { value: 3, label: 'Q' },
  { value: 4, label: 'Q' },
  { value: 5, label: 'S' },
  { value: 6, label: 'S' },
  { value: 7, label: 'D' },
];

/** O que o toque grava: sim/não alterna 1 e 0; número e duração vão à meta (ou zeram). */
export function nextHabitValue(h: Pick<Habit, 'kind' | 'target' | 'today'>): number {
  if (h.kind === 'BOOLEAN') return h.today.done ? 0 : 1;
  return h.today.done ? 0 : (h.target ?? 1);
}

/** "2 de 3 na semana". */
export function habitWeekLabel(h: Pick<Habit, 'week'>): string {
  return `${h.week.done} de ${h.week.goal} na semana`;
}

/** "Da Helena · Academia Demo". */
export function habitFromLabel(h: Pick<Habit, 'from'>): string | null {
  if (!h.from) return null;
  const first = h.from.name.trim().split(/\s+/)[0] ?? h.from.name;
  return h.from.community ? `Da ${first} · ${h.from.community}` : `Da ${first}`;
}

/** O que falta para salvar, ou nulo. A API diz o resto. */
export function habitInputError(input: HabitInput): string | null {
  if (!input.name.trim()) return 'Dê um nome ao hábito';
  if ([...input.name.trim()].length > HABIT_LIMITS.name) return 'Nome longo demais';
  if (input.kind !== 'BOOLEAN') {
    const t = input.target;
    if (t == null || !Number.isInteger(t) || t < 1 || t > HABIT_LIMITS.target) {
      return 'Defina a meta do dia';
    }
  }
  if (input.frequency === 'WEEKDAYS' && !(input.weekdays ?? []).length) {
    return 'Escolha pelo menos um dia';
  }
  if (input.frequency === 'TIMES_PER_WEEK') {
    const n = input.timesPerWeek;
    if (n == null || n < 1 || n > 7) return 'De 1 a 7 vezes por semana';
  }
  return null;
}

/** O formulário a partir de um modelo da biblioteca. */
export function habitInputFromLibrary(l: LibraryHabit): HabitInput {
  return {
    name: l.name,
    emoji: l.emoji,
    kind: l.kind,
    target: l.target,
    unit: l.unit,
    frequency: l.frequency,
    weekdays: l.weekdays,
    timesPerWeek: l.timesPerWeek,
    reminderTime:
      l.reminderMinute == null
        ? null
        : `${String(Math.floor(l.reminderMinute / 60)).padStart(2, '0')}:${String(l.reminderMinute % 60).padStart(2, '0')}`,
    libraryKey: l.key,
  };
}

/** O formulário a partir de um hábito existente (editar ou aceitar com ajuste). */
export function habitInputFromHabit(h: Habit): HabitInput {
  return {
    name: h.name,
    emoji: h.emoji,
    kind: h.kind,
    target: h.target,
    unit: h.unit,
    frequency: h.frequency,
    weekdays: h.weekdays,
    timesPerWeek: h.timesPerWeek,
    reminderTime: h.reminder?.time ?? h.suggestedReminderTime ?? null,
  };
}

export const EMPTY_HABIT: HabitInput = {
  name: '',
  emoji: null,
  kind: 'BOOLEAN',
  target: null,
  unit: null,
  frequency: 'DAILY',
  weekdays: [],
  timesPerWeek: 3,
  reminderTime: null,
};

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const habitsApi = {
  today: () => apiFetch<HabitsToday>('/api/habits'),
  library: () => apiFetch<LibraryHabit[]>('/api/habits/library'),
  get: (id: string) => apiFetch<Habit>(`/api/habits/${id}`),
  create: (input: HabitInput) => apiFetch<Habit>('/api/habits', json('POST', input)),
  update: (id: string, input: Partial<HabitInput>) =>
    apiFetch<Habit>(`/api/habits/${id}`, json('PATCH', input)),
  remove: (id: string) => apiFetch<{ deleted: true }>(`/api/habits/${id}`, json('DELETE')),
  log: (id: string, date: string, value: number) =>
    apiFetch<Habit>(`/api/habits/${id}/logs/${date}`, json('PUT', { value })),
  accept: (id: string, adjust: Partial<HabitInput> = {}) =>
    apiFetch<Habit>(`/api/habits/${id}/accept`, json('POST', adjust)),
  decline: (id: string) => apiFetch<{ declined: true }>(`/api/habits/${id}/decline`, json('POST')),
};

// ------------------------------------------------------------------ equipe

export interface HabitTemplate {
  /** `library:<key>` nos da biblioteca padrão. */
  id: string;
  source: 'community' | 'library';
  name: string;
  emoji: string | null;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
  reminderTime: string | null;
  targetLabel: string | null;
  frequencyLabel: string;
  sentCount: number;
}

export interface GroupHabits {
  library: HabitTemplate[];
  community: HabitTemplate[];
}

export type HabitSendStatus = 'NOT_OPENED' | 'OPENED' | 'ACCEPTED' | 'DECLINED';

export interface HabitSendRow {
  membershipId: string | null;
  name: string;
  status: HabitSendStatus;
  week: { done: number; goal: number } | null;
  notShared: boolean;
  sentAt: string;
}

export interface HabitSendStatusView {
  template: HabitTemplate;
  rows: HabitSendRow[];
  averagePercent: number | null;
  sharingCount: number;
}

export interface HabitRecipient {
  membershipId: string;
  name: string;
  alreadyHas: boolean;
}

export const HABIT_SEND_STATUS_LABEL: Record<HabitSendStatus, string> = {
  NOT_OPENED: 'não abriu',
  OPENED: 'abriu, sem resposta',
  ACCEPTED: 'aceitou',
  DECLINED: 'recusou',
};

/** "2 de 3", "não compartilha" ou "—" na coluna de constância. */
export function habitSendConsistency(r: HabitSendRow): string {
  if (r.week) return `${r.week.done} de ${r.week.goal}`;
  if (r.notShared) return 'não compartilha';
  return '—';
}

/** O modelo vira formulário (Pn-34b "Personalizar"). */
export function habitInputFromTemplate(t: HabitTemplate): HabitInput {
  return {
    name: t.name,
    emoji: t.emoji,
    kind: t.kind,
    target: t.target,
    unit: t.unit,
    frequency: t.frequency,
    weekdays: t.weekdays,
    timesPerWeek: t.timesPerWeek,
    reminderTime: t.reminderTime,
  };
}

const gbase = (groupId: string) => `/api/groups/${groupId}/habits`;

export const groupHabitsApi = {
  list: (groupId: string) => apiFetch<GroupHabits>(gbase(groupId)),
  create: (groupId: string, input: HabitInput) =>
    apiFetch<HabitTemplate>(gbase(groupId), json('POST', withoutLibraryKey(input))),
  update: (groupId: string, id: string, input: Partial<HabitInput>) =>
    apiFetch<HabitTemplate>(`${gbase(groupId)}/${id}`, json('PATCH', withoutLibraryKey(input))),
  remove: (groupId: string, id: string) =>
    apiFetch<{ deleted: true }>(`${gbase(groupId)}/${id}`, json('DELETE')),
  recipients: (groupId: string, id: string) =>
    apiFetch<HabitRecipient[]>(`${gbase(groupId)}/${id}/recipients`),
  send: (groupId: string, id: string, membershipIds: string[]) =>
    apiFetch<{ sent: number; skipped: number }>(
      `${gbase(groupId)}/${id}/send`,
      json('POST', { membershipIds }),
    ),
  status: (groupId: string, id: string) =>
    apiFetch<HabitSendStatusView>(`${gbase(groupId)}/${id}/status`),
};

function withoutLibraryKey<T extends Partial<HabitInput>>(input: T): Omit<T, 'libraryKey'> {
  const rest = { ...input };
  delete rest.libraryKey;
  return rest;
}

// ------------------------------------------- lista e formulário (web e app)

/** A regra de "feito" da API (`habit-rules.ts`, `isDone`). */
function isDone(h: Pick<Habit, 'kind' | 'target'>, value: number): boolean {
  if (value <= 0) return false;
  if (h.kind === 'BOOLEAN') return true;
  return value >= (h.target ?? 1);
}

/**
 * A frase de progresso, igual à da API (`progressMessage` em
 * `habit.service.ts`): a marcação otimista troca a frase sem esperar a volta.
 */
export function habitProgressMessage(done: number, due: number): string {
  if (due === 0) return 'Nenhum hábito para hoje';
  if (done >= due) return 'Dia fechado. Amanhã tem mais.';
  if (done === 0) return 'Um toque marca o hábito como feito';
  const left = due - done;
  return left === 1 ? 'Falta 1 para fechar o dia' : `Faltam ${left} para fechar o dia`;
}

function recount(t: HabitsToday, items: Habit[], pending: Habit[] = t.pending): HabitsToday {
  const due = items.filter((h) => h.today.due);
  const done = due.filter((h) => h.today.done).length;
  return {
    ...t,
    items,
    pending,
    done,
    due: due.length,
    message: habitProgressMessage(done, due.length),
  };
}

/** O toque antes da resposta: o valor novo, o "feito", a semana e o contador. */
export function applyHabitLog(t: HabitsToday, id: string, value: number): HabitsToday {
  if (!t.items.some((h) => h.id === id)) return t;
  const items = t.items.map((h) => {
    if (h.id !== id) return h;
    const done = isDone(h, value);
    const delta = Number(done) - Number(h.today.done);
    const weekDone = Math.min(h.week.goal, Math.max(0, h.week.done + delta));
    return {
      ...h,
      today: { ...h.today, value, done },
      week: { ...h.week, done: weekDone },
    };
  });
  return recount(t, items);
}

/** A resposta da API no lugar do otimista; o pendente aceito passa para a lista. */
export function replaceHabit(t: HabitsToday, habit: Habit): HabitsToday {
  const pending = t.pending.filter((h) => h.id !== habit.id);
  if (habit.status !== 'ACTIVE') return recount(t, t.items, pending);
  const known = t.items.some((h) => h.id === habit.id);
  const items = known ? t.items.map((h) => (h.id === habit.id ? habit : h)) : [...t.items, habit];
  return recount(t, items, pending);
}

/** Recusado ou apagado: sai das duas listas. */
export function removeHabit(t: HabitsToday, id: string): HabitsToday {
  return recount(
    t,
    t.items.filter((h) => h.id !== id),
    t.pending.filter((h) => h.id !== id),
  );
}

/** "2 de 5". */
export function habitsCountLabel(t: Pick<HabitsToday, 'done' | 'due'>): string {
  return `${t.done} de ${t.due}`;
}

// ------------------------------------------------------------- formulário

export type HabitFormMode = 'create' | 'edit' | 'accept';

/** `/habits/new` cria; `/habits/<id>` edita; `?accept=1` aceita o pendente com ajuste. */
export function habitFormMode(p: { id?: string; accept?: string }): HabitFormMode {
  if (!p.id) return 'create';
  return p.accept === '1' ? 'accept' : 'edit';
}

/** O formulário inicial: o hábito existente, o modelo da biblioteca (`?from=`) ou o vazio. */
export function initialHabitInput(p: {
  habit?: Habit | null;
  library?: readonly LibraryHabit[];
  from?: string;
}): HabitInput {
  if (p.habit) return habitInputFromHabit(p.habit);
  const lib = p.from ? p.library?.find((l) => l.key === p.from) : undefined;
  return lib ? habitInputFromLibrary(lib) : EMPTY_HABIT;
}

/** A meta digitada: só inteiro positivo; o resto vira nulo e o `habitInputError` avisa. */
export function parseTargetText(text: string): number | null {
  const t = text.trim();
  return /^\d+$/.test(t) ? Number(t) : null;
}

export function toggleWeekday(days: readonly number[], day: number): number[] {
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
  return next.sort((a, b) => a - b);
}

/** Trocar o tipo: duração é em minutos; a meta já digitada fica. */
export function withHabitKind(input: HabitInput, kind: HabitKind): HabitInput {
  if (kind === 'BOOLEAN') return { ...input, kind };
  const fallback = kind === 'DURATION' ? 10 : 1;
  return {
    ...input,
    kind,
    target: input.target ?? fallback,
    unit: kind === 'DURATION' ? 'min' : input.kind === 'DURATION' ? null : (input.unit ?? null),
  };
}

/** O horário que o seletor mostra quando a pessoa liga o lembrete (o sugerido do Pn-34b). */
export const DEFAULT_REMINDER_TIME = '19:00';

/** Horas de 1 em 1, minutos de 5 em 5; horário quebrado cai no múltiplo de 5 antes. */
export function stepReminder(time: string | null, dHours: number, dMinutes: number): string {
  const base = clockMinute(time ?? DEFAULT_REMINDER_TIME) ?? clockMinute(DEFAULT_REMINDER_TIME)!;
  const rounded = base - (base % 5);
  return clockLabel(stepClock(rounded, dHours, dMinutes));
}

/** O que vai para a API: sem o que a escolha não usa. */
export function habitInputForSave(input: HabitInput): HabitInput {
  const out: HabitInput = {
    name: input.name.trim(),
    emoji: input.emoji?.trim() || null,
    kind: input.kind,
    target: input.kind === 'BOOLEAN' ? null : (input.target ?? null),
    unit: input.kind === 'BOOLEAN' ? null : input.unit?.trim() || null,
    frequency: input.frequency,
    weekdays: input.frequency === 'WEEKDAYS' ? [...(input.weekdays ?? [])] : [],
    timesPerWeek: input.frequency === 'TIMES_PER_WEEK' ? (input.timesPerWeek ?? null) : null,
    reminderTime: input.reminderTime ?? null,
  };
  if (input.libraryKey) out.libraryKey = input.libraryKey;
  return out;
}
