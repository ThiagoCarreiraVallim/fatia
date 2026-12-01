import { formatDecimal } from './format';
import { apiFetch } from './http';

/**
 * Avaliação física (#383): Al-G2, G3, G3b e G4 no app e na web, e Pn-17 e a
 * aba Corpo da ficha no painel. O catálogo espelha `apps/api/src/assessments/
 * assessment-math.ts`; quem confere as faixas é a API.
 */

export type AssessmentSection =
  'WEIGHT_HEIGHT' | 'CIRCUMFERENCES' | 'SKINFOLDS' | 'BIOIMPEDANCE' | 'TESTS';
export type AssessmentPerformer = 'MEMBER' | 'TEAM';
export type AssessmentRequestStatus = 'PENDING' | 'OVERDUE' | 'DONE' | 'CANCELLED';

export const ASSESSMENT_FIELD_KEYS = [
  'weightKg',
  'heightCm',
  'chestCm',
  'waistCm',
  'abdomenCm',
  'hipCm',
  'armCm',
  'thighCm',
  'calfCm',
  'skinfoldChestMm',
  'skinfoldMidaxillaryMm',
  'skinfoldTricepsMm',
  'skinfoldSubscapularMm',
  'skinfoldAbdominalMm',
  'skinfoldSuprailiacMm',
  'skinfoldThighMm',
  'skinfoldFatPercent',
  'bioFatPercent',
  'bioLeanMassKg',
  'bioWaterPercent',
  'bioVisceralFat',
  'bioBmrKcal',
  'jumpCm',
  'pushups',
  'plankSeconds',
  'restingHeartRate',
  'bloodPressureSys',
  'bloodPressureDia',
] as const;
export type AssessmentFieldKey = (typeof ASSESSMENT_FIELD_KEYS)[number];
/** O que a pessoa digita: o % das dobras é calculado. */
export type AssessmentInputKey = Exclude<AssessmentFieldKey, 'skinfoldFatPercent'>;
export type AssessmentValues = Record<AssessmentFieldKey, number | null>;

export interface AssessmentField {
  key: AssessmentFieldKey;
  section: AssessmentSection;
  /** Rótulo do formulário ("Cintura"). */
  label: string;
  unit: string;
  integer: boolean;
  min: number;
  max: number;
}

const f = (
  key: AssessmentFieldKey,
  section: AssessmentSection,
  label: string,
  unit: string,
  min: number,
  max: number,
  integer = false,
): AssessmentField => ({ key, section, label, unit, min, max, integer });

export const ASSESSMENT_FIELDS: readonly AssessmentField[] = [
  f('weightKg', 'WEIGHT_HEIGHT', 'Peso', 'kg', 20, 400),
  f('heightCm', 'WEIGHT_HEIGHT', 'Altura', 'cm', 100, 250),
  f('chestCm', 'CIRCUMFERENCES', 'Tórax', 'cm', 30, 250),
  f('waistCm', 'CIRCUMFERENCES', 'Cintura', 'cm', 30, 250),
  f('abdomenCm', 'CIRCUMFERENCES', 'Abdome', 'cm', 30, 250),
  f('hipCm', 'CIRCUMFERENCES', 'Quadril', 'cm', 30, 250),
  f('armCm', 'CIRCUMFERENCES', 'Braço', 'cm', 10, 100),
  f('thighCm', 'CIRCUMFERENCES', 'Coxa', 'cm', 20, 150),
  f('calfCm', 'CIRCUMFERENCES', 'Panturrilha', 'cm', 15, 100),
  f('skinfoldChestMm', 'SKINFOLDS', 'Peitoral', 'mm', 1, 80),
  f('skinfoldMidaxillaryMm', 'SKINFOLDS', 'Axilar média', 'mm', 1, 80),
  f('skinfoldTricepsMm', 'SKINFOLDS', 'Tricipital', 'mm', 1, 80),
  f('skinfoldSubscapularMm', 'SKINFOLDS', 'Subescapular', 'mm', 1, 80),
  f('skinfoldAbdominalMm', 'SKINFOLDS', 'Abdominal', 'mm', 1, 80),
  f('skinfoldSuprailiacMm', 'SKINFOLDS', 'Suprailíaca', 'mm', 1, 80),
  f('skinfoldThighMm', 'SKINFOLDS', 'Coxa', 'mm', 1, 80),
  f('skinfoldFatPercent', 'SKINFOLDS', '% de gordura (dobras)', '%', 2, 70),
  f('bioFatPercent', 'BIOIMPEDANCE', '% de gordura', '%', 2, 70),
  f('bioLeanMassKg', 'BIOIMPEDANCE', 'Massa magra', 'kg', 10, 200),
  f('bioWaterPercent', 'BIOIMPEDANCE', 'Água', '%', 20, 80),
  f('bioVisceralFat', 'BIOIMPEDANCE', 'Gordura visceral', 'nível', 1, 60),
  f('bioBmrKcal', 'BIOIMPEDANCE', 'TMB da balança', 'kcal', 500, 5000, true),
  f('jumpCm', 'TESTS', 'Salto vertical', 'cm', 1, 150),
  f('pushups', 'TESTS', 'Flexões', 'repetições', 0, 300, true),
  f('plankSeconds', 'TESTS', 'Prancha', 's', 0, 3600, true),
  f('restingHeartRate', 'TESTS', 'FC de repouso', 'bpm', 25, 220, true),
  f('bloodPressureSys', 'TESTS', 'PA sistólica', 'mmHg', 60, 260, true),
  f('bloodPressureDia', 'TESTS', 'PA diastólica', 'mmHg', 30, 160, true),
];

/** Os campos que se digitam, sem o % calculado. */
export const ASSESSMENT_INPUT_FIELDS = ASSESSMENT_FIELDS.filter(
  (x): x is AssessmentField & { key: AssessmentInputKey } => x.key !== 'skinfoldFatPercent',
);

export const ASSESSMENT_SECTIONS: readonly AssessmentSection[] = [
  'WEIGHT_HEIGHT',
  'CIRCUMFERENCES',
  'SKINFOLDS',
  'BIOIMPEDANCE',
  'TESTS',
];

export const SECTION_LABEL: Record<AssessmentSection, string> = {
  WEIGHT_HEIGHT: 'Peso e altura',
  CIRCUMFERENCES: 'Circunferências',
  SKINFOLDS: 'Dobras cutâneas',
  BIOIMPEDANCE: 'Bioimpedância',
  TESTS: 'Testes',
};

/** A linha de ajuda de cada seção (Al-G3). */
export const SECTION_HINT: Record<AssessmentSection, string> = {
  WEIGHT_HEIGHT: 'O peso também entra no seu gráfico de peso.',
  CIRCUMFERENCES: 'Com a fita, em cm. Preencha só o que mediu.',
  SKINFOLDS: 'Pollock 7, em mm. Com as 7 dobras, o % de gordura sai sozinho.',
  BIOIMPEDANCE: 'Os números da balança de bioimpedância.',
  TESTS: 'Salto, flexões, prancha e, se mediu, a pressão e a frequência em repouso.',
};

export interface CustomValue {
  name: string;
  unit: string;
  value: number;
}

export interface Assessment {
  id: string;
  takenOn: string;
  confirmed: boolean;
  author: 'self' | 'team';
  authorName: string | null;
  byViewer: boolean;
  requestId: string | null;
  requestedByName: string | null;
  values: AssessmentValues;
  bodyFatPercent: number | null;
  sections: AssessmentSection[];
  custom: CustomValue[];
  notes: string | null;
  createdAt: string;
}

export interface AssessmentList {
  assessments: Assessment[];
  /** Registradas pela equipe, esperando o aceite. */
  toConfirm: Assessment[];
}

export interface AssessmentRequest {
  id: string;
  title: string;
  groupId: string;
  groupName: string;
  requestedByName: string | null;
  sections: AssessmentSection[];
  customMetrics: Array<{ id: string; name: string; unit: string }>;
  dueOn: string;
  repeatEveryDays: number | null;
  performer: AssessmentPerformer;
  status: AssessmentRequestStatus;
  doneAt: string | null;
  assessmentId: string | null;
}

export interface CompareRow {
  key: string;
  section: AssessmentSection | 'CUSTOM';
  label: string;
  unit: string;
  a: number | null;
  b: number | null;
  diff: number | null;
}

export interface AssessmentComparison {
  a: { id: string; takenOn: string };
  b: { id: string; takenOn: string };
  rows: CompareRow[];
}

export type AssessmentInput = Partial<Record<AssessmentInputKey, number | null>> & {
  takenOn?: string;
  notes?: string | null;
  custom?: Array<{ metricId: string; value: number }>;
};

export interface TeamAssessmentRequest {
  id: string;
  title: string;
  membershipId: string | null;
  memberName: string;
  requestedByName: string | null;
  isMine: boolean;
  canCancel: boolean;
  sections: AssessmentSection[];
  customMetrics: Array<{ id: string; name: string; unit: string }>;
  dueOn: string;
  repeatEveryDays: number | null;
  performer: AssessmentPerformer;
  status: AssessmentRequestStatus;
  doneAt: string | null;
  createdAt: string;
}

export interface TeamAssessmentRequestList {
  counts: { pending: number; overdue: number; doneLast30: number };
  requests: TeamAssessmentRequest[];
}

export interface StudentAssessments extends AssessmentList {
  weight: {
    currentKg: number | null;
    deltaKg: number;
    sinceDays: number;
    points: Array<{ date: string; weightKg: number }>;
  };
  energy: { bmrKcal: number; dailyKcal: number | null } | null;
}

export interface CreateAssessmentRequestInput {
  membershipIds: string[];
  sections: AssessmentSection[];
  customMetrics?: Array<{ name: string; unit: string }>;
  dueOn: string;
  repeatEveryDays?: number;
  performer: AssessmentPerformer;
}

// ------------------------------------------------------------------ textos

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "12 out", de um YYYY-MM-DD. */
export function assessmentDay(ymd: string): string {
  const [, m, d] = ymd.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

/** "sex, 7 nov". */
export function assessmentWeekday(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const wd = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return `${WEEKDAYS[wd]}, ${assessmentDay(ymd)}`;
}

const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** "Avaliação de novembro" (Pn-05b, Pn-05c), pelo mês do dia. */
export function assessmentMonthTitle(ymd: string): string {
  return `Avaliação de ${MONTHS_LONG[Number(ymd.slice(5, 7)) - 1]}`;
}

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || 'a equipe';

/** "por você" ou "por Helena" (Al-G2). */
export function authorLine(a: Pick<Assessment, 'author' | 'authorName'>): string {
  return a.author === 'self' ? 'por você' : `por ${firstName(a.authorName)}`;
}

export function repeatLabel(days: number | null): string {
  return days ? `a cada ${days} dias` : 'única';
}

/** "Até sex, 7 nov · a cada 30 dias" (Al-G2) ou "Atrasada desde 7 nov". */
export function requestDueLine(
  r: Pick<AssessmentRequest, 'dueOn' | 'repeatEveryDays' | 'status'>,
): string {
  const due =
    r.status === 'OVERDUE'
      ? `Atrasada desde ${assessmentDay(r.dueOn)}`
      : `Até ${assessmentWeekday(r.dueOn)}`;
  return r.repeatEveryDays ? `${due} · ${repeatLabel(r.repeatEveryDays)}` : due;
}

/** "Helena pediu uma avaliação". */
export function requestHeadline(r: Pick<AssessmentRequest, 'requestedByName'>): string {
  return `${r.requestedByName ? firstName(r.requestedByName) : 'A equipe'} pediu uma avaliação`;
}

export const REQUEST_STATUS_LABEL: Record<AssessmentRequestStatus, string> = {
  PENDING: 'Pedida',
  OVERDUE: 'Atrasada',
  DONE: 'Feita',
  CANCELLED: 'Cancelada',
};

export const PERFORMER_LABEL: Record<AssessmentPerformer, string> = {
  MEMBER: 'A pessoa, no app',
  TEAM: 'A equipe, junto',
};

/** Um número de medida em pt-BR: "70,2", "78", "1.390" para kcal. */
export function formatMeasure(value: number | null, key?: AssessmentFieldKey): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const field = key ? ASSESSMENT_FIELDS.find((x) => x.key === key) : undefined;
  if (field?.integer || Number.isInteger(value)) return value.toLocaleString('pt-BR');
  return formatDecimal(value, Math.round(value * 10) === value * 10 ? 1 : 2);
}

/** Os três números do cartão de Al-G2: peso, % de gordura e cintura. */
export function assessmentHighlights(
  a: Pick<Assessment, 'values' | 'bodyFatPercent'>,
): Array<{ key: string; value: string; label: string }> {
  return [
    { key: 'weight', value: formatMeasure(a.values.weightKg), label: 'kg' },
    {
      key: 'fat',
      value: a.bodyFatPercent === null ? '—' : `${formatMeasure(a.bodyFatPercent)}%`,
      label: 'gordura',
    },
    { key: 'waist', value: formatMeasure(a.values.waistCm), label: 'cintura' },
  ];
}

/** "−2,5 kg", "+1 cm", "0 cm"; travessão sem um dos lados. */
export function compareDiffLabel(row: Pick<CompareRow, 'diff' | 'unit'>): string {
  if (row.diff === null) return '—';
  const sign = row.diff > 0 ? '+' : row.diff < 0 ? '−' : '';
  return `${sign}${formatMeasure(Math.abs(row.diff))} ${row.unit}`;
}

// ------------------------------------------------------------------ formulário

export type AssessmentForm = Partial<Record<AssessmentInputKey, string>>;

/** "70,2" ou "70.2" → 70.2; vazio → null; texto que não é número → NaN. */
export function parseMeasure(text: string | undefined): number | null {
  const t = (text ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return Number.NaN;
  return Number(t.replace(',', '.'));
}

/** A mensagem do campo, ou null se está bom (ou vazio). */
export function measureError(field: AssessmentField, text: string | undefined): string | null {
  const v = parseMeasure(text);
  if (v === null) return null;
  if (Number.isNaN(v)) return 'Use só números, como 70,2.';
  if (field.integer && !Number.isInteger(v)) return 'Use um número inteiro.';
  if (v < field.min || v > field.max) return `Entre ${field.min} e ${field.max} ${field.unit}.`;
  return null;
}

/** As seções com ao menos um campo preenchido: o contador N/5. */
export function filledFormSections(form: AssessmentForm): AssessmentSection[] {
  return ASSESSMENT_SECTIONS.filter((s) =>
    ASSESSMENT_INPUT_FIELDS.some((x) => x.section === s && parseMeasure(form[x.key]) !== null),
  );
}

/** "N/3" do pedido (Al-G3b): seções e métricas próprias pedidas já preenchidas. */
export function requestedProgress(
  r: Pick<AssessmentRequest, 'sections' | 'customMetrics'>,
  form: AssessmentForm,
  custom: Record<string, string>,
): { done: number; total: number } {
  const filled = new Set(filledFormSections(form));
  const done =
    r.sections.filter((s) => filled.has(s)).length +
    r.customMetrics.filter((m) => parseMeasure(custom[m.id]) !== null).length;
  return { done, total: r.sections.length + r.customMetrics.length };
}

/**
 * O formulário vira o corpo do POST: só o que foi preenchido. `errors` traz o
 * primeiro problema de cada campo; com algum erro, não envie.
 */
export function assessmentInputFrom(
  form: AssessmentForm,
  custom: Record<string, string> = {},
): { input: AssessmentInput; errors: Partial<Record<string, string>>; empty: boolean } {
  const input: AssessmentInput = {};
  const errors: Partial<Record<string, string>> = {};
  for (const field of ASSESSMENT_INPUT_FIELDS) {
    const err = measureError(field, form[field.key]);
    if (err) errors[field.key] = err;
    const v = parseMeasure(form[field.key]);
    if (v !== null && !Number.isNaN(v)) input[field.key] = v;
  }
  const customValues = Object.entries(custom)
    .map(([metricId, text]) => ({ metricId, value: parseMeasure(text) }))
    .filter((c): c is { metricId: string; value: number } => c.value !== null);
  for (const c of customValues) if (Number.isNaN(c.value)) errors[c.metricId] = 'Use só números.';
  const okCustom = customValues.filter((c) => !Number.isNaN(c.value));
  if (okCustom.length) input.custom = okCustom;
  const empty = Object.keys(input).length === 0;
  return { input, errors, empty };
}

// ------------------------------------------------------------------ comparação

/** Os dois mais recentes por padrão (Al-G4): A o mais antigo, B o mais novo. */
export function defaultComparePair(list: Assessment[]): { a: string; b: string } | null {
  if (list.length < 2) return null;
  return { a: list[1]!.id, b: list[0]!.id };
}

/** A série de uma medida ao longo das avaliações, da mais antiga à mais nova (gráfico de Al-G4). */
export function measureSeries(
  list: Assessment[],
  key: string,
): Array<{ id: string; takenOn: string; value: number }> {
  return [...list]
    .reverse()
    .map((a) => {
      if (key.startsWith('custom:')) {
        const [name, unit] = key.slice(7).split('|');
        const c = a.custom.find(
          (x) => x.name.toLowerCase() === name?.toLowerCase() && x.unit === unit,
        );
        return { id: a.id, takenOn: a.takenOn, value: c?.value ?? null };
      }
      const v =
        key === 'bodyFatPercent' ? a.bodyFatPercent : (a.values[key as AssessmentFieldKey] ?? null);
      return { id: a.id, takenOn: a.takenOn, value: v };
    })
    .filter((p): p is { id: string; takenOn: string; value: number } => p.value !== null);
}

// ------------------------------------------------------------------ API

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const pair = (a: string, b: string) => new URLSearchParams({ a, b }).toString();

export const assessmentsApi = {
  list: () => apiFetch<AssessmentList>('/api/assessments'),
  create: (input: AssessmentInput) => apiFetch<Assessment>('/api/assessments', json('POST', input)),
  get: (id: string) => apiFetch<Assessment>(`/api/assessments/${id}`),
  confirm: (id: string) => apiFetch<Assessment>(`/api/assessments/${id}/confirm`, json('POST')),
  remove: (id: string) =>
    apiFetch<{ deleted: true }>(`/api/assessments/${id}`, { method: 'DELETE' }),
  compare: (a: string, b: string) =>
    apiFetch<AssessmentComparison>(`/api/assessments/compare?${pair(a, b)}`),
  /** O link de 10 minutos do PDF, para abrir no navegador. */
  comparePdf: (a: string, b: string) =>
    apiFetch<{ url: string; expiresAt: string }>(`/api/assessments/compare/pdf?${pair(a, b)}`),
  requests: () => apiFetch<AssessmentRequest[]>('/api/assessments/requests'),
  request: (id: string) => apiFetch<AssessmentRequest>(`/api/assessments/requests/${id}`),
  submit: (id: string, input: AssessmentInput) =>
    apiFetch<Assessment>(`/api/assessments/requests/${id}/submit`, json('POST', input)),
};

const student = (m: string) => `/api/professional/students/${m}/assessments`;

export const teamAssessmentsApi = {
  createRequests: (groupId: string, input: CreateAssessmentRequestInput) =>
    apiFetch<TeamAssessmentRequest[]>(
      `/api/groups/${groupId}/assessments/requests`,
      json('POST', input),
    ),
  listRequests: (groupId: string, membershipId?: string) =>
    apiFetch<TeamAssessmentRequestList>(
      `/api/groups/${groupId}/assessments/requests${membershipId ? `?membershipId=${membershipId}` : ''}`,
    ),
  cancel: (groupId: string, requestId: string) =>
    apiFetch<{ ok: true }>(`/api/groups/${groupId}/assessments/requests/${requestId}`, {
      method: 'DELETE',
    }),
  student: (membershipId: string) => apiFetch<StudentAssessments>(student(membershipId)),
  compare: (membershipId: string, a: string, b: string) =>
    apiFetch<AssessmentComparison>(`${student(membershipId)}/compare?${pair(a, b)}`),
  comparePdf: (membershipId: string, a: string, b: string) =>
    apiFetch<{ url: string; expiresAt: string }>(
      `${student(membershipId)}/compare/pdf?${pair(a, b)}`,
    ),
  record: (membershipId: string, input: AssessmentInput & { requestId?: string }) =>
    apiFetch<Assessment>(student(membershipId), json('POST', input)),
};

/** Chaves do React Query, iguais na web e no app. */
export const assessmentKeys = {
  all: ['assessments'] as const,
  list: () => ['assessments', 'list'] as const,
  one: (id: string) => ['assessments', 'one', id] as const,
  requests: () => ['assessments', 'requests'] as const,
  request: (id: string) => ['assessments', 'requests', id] as const,
  compare: (a: string, b: string) => ['assessments', 'compare', a, b] as const,
};
