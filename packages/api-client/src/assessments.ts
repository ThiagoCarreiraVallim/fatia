import { formatDecimal } from './format';
import { apiFetch } from './http';
import type { ChipTone } from './seats-panel';

/**
 * Avaliação física (#383): Al-G2, G3, G3b e G4 no app e na web, e Pn-17 e a
 * aba Corpo da ficha no painel. O catálogo espelha `apps/api/src/assessments/
 * assessment-math.ts`; quem confere as faixas é a API.
 */

export type AssessmentSection =
  'WEIGHT_HEIGHT' | 'CIRCUMFERENCES' | 'SKINFOLDS' | 'BIOIMPEDANCE' | 'VITALS' | 'TESTS';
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
  /** A linha embaixo do nome quando a equipe pede (Al-G3b: "melhor de 3 tentativas"). */
  hint?: string;
}

const f = (
  key: AssessmentFieldKey,
  section: AssessmentSection,
  label: string,
  unit: string,
  min: number,
  max: number,
  integer = false,
  hint?: string,
): AssessmentField => ({ key, section, label, unit, min, max, integer, ...(hint && { hint }) });

export const ASSESSMENT_FIELDS: readonly AssessmentField[] = [
  f('weightKg', 'WEIGHT_HEIGHT', 'Peso', 'kg', 20, 400),
  f('heightCm', 'WEIGHT_HEIGHT', 'Altura', 'cm', 100, 250),
  // Na ordem da prancha Al-G3: cintura, quadril, braço e coxa primeiro.
  f('waistCm', 'CIRCUMFERENCES', 'Cintura', 'cm', 30, 250),
  f('hipCm', 'CIRCUMFERENCES', 'Quadril', 'cm', 30, 250),
  f('armCm', 'CIRCUMFERENCES', 'Braço D', 'cm', 10, 100),
  f('thighCm', 'CIRCUMFERENCES', 'Coxa D', 'cm', 20, 150),
  f('chestCm', 'CIRCUMFERENCES', 'Tórax', 'cm', 30, 250),
  f('abdomenCm', 'CIRCUMFERENCES', 'Abdome', 'cm', 30, 250),
  f('calfCm', 'CIRCUMFERENCES', 'Panturrilha', 'cm', 15, 100),
  f('skinfoldChestMm', 'SKINFOLDS', 'Peitoral', 'mm', 1, 80),
  f('skinfoldAbdominalMm', 'SKINFOLDS', 'Abdominal', 'mm', 1, 80),
  f('skinfoldThighMm', 'SKINFOLDS', 'Coxa', 'mm', 1, 80),
  f('skinfoldTricepsMm', 'SKINFOLDS', 'Tríceps', 'mm', 1, 80),
  f('skinfoldMidaxillaryMm', 'SKINFOLDS', 'Axilar média', 'mm', 1, 80),
  f('skinfoldSubscapularMm', 'SKINFOLDS', 'Subescapular', 'mm', 1, 80),
  f('skinfoldSuprailiacMm', 'SKINFOLDS', 'Suprailíaca', 'mm', 1, 80),
  f('skinfoldFatPercent', 'SKINFOLDS', '% gordura (dobras)', '%', 2, 70),
  f('bioFatPercent', 'BIOIMPEDANCE', '% gordura', '%', 2, 70),
  f('bioLeanMassKg', 'BIOIMPEDANCE', 'Massa magra', 'kg', 10, 200),
  f('bioWaterPercent', 'BIOIMPEDANCE', 'Água', '%', 20, 80),
  f('bioVisceralFat', 'BIOIMPEDANCE', 'Gordura visceral', 'nível', 1, 60),
  f('bioBmrKcal', 'BIOIMPEDANCE', 'TMB da balança', 'kcal', 500, 5000, true),
  f('bloodPressureSys', 'VITALS', 'Pressão máxima', 'mmHg', 60, 260, true),
  f('bloodPressureDia', 'VITALS', 'Pressão mínima', 'mmHg', 30, 160, true),
  f('restingHeartRate', 'VITALS', 'FC (bpm)', 'bpm', 25, 220, true),
  f('jumpCm', 'TESTS', 'Salto vertical', 'cm', 1, 150, false, 'melhor de 3 tentativas'),
  f('pushups', 'TESTS', 'Flexões em 1 minuto', 'reps', 0, 300, true, 'pode ser com joelho apoiado'),
  f('plankSeconds', 'TESTS', 'Prancha', 'seg', 0, 3600, true, 'até não aguentar'),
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
  'VITALS',
  'TESTS',
];

/** As cinco de Al-G3, as do contador N/5. Os testes vêm depois, opcionais. */
export const BODY_SECTIONS: readonly AssessmentSection[] = ASSESSMENT_SECTIONS.filter(
  (x) => x !== 'TESTS',
);

export const SECTION_LABEL: Record<AssessmentSection, string> = {
  WEIGHT_HEIGHT: 'Básico',
  CIRCUMFERENCES: 'Circunferências',
  SKINFOLDS: 'Dobras cutâneas',
  BIOIMPEDANCE: 'Bioimpedância',
  VITALS: 'Pressão e FC',
  TESTS: 'Testes',
};

/** A linha embaixo do nome da seção fechada e vazia (Al-G3, Pn-17c). */
export const SECTION_HINT: Record<AssessmentSection, string> = {
  WEIGHT_HEIGHT: 'peso e altura',
  CIRCUMFERENCES: 'cm · cintura, quadril, braço, coxa',
  SKINFOLDS: 'Pollock 7 · calcula o %',
  BIOIMPEDANCE: '% gordura, massa magra',
  VITALS: 'Em repouso',
  TESTS: 'salto, flexões, prancha',
};

/**
 * A linha da seção: o que foi preenchido ("70,2 kg · 168 cm"), ou a dica
 * quando está vazia.
 */
export function sectionSummary(section: AssessmentSection, form: AssessmentForm): string {
  const parts = ASSESSMENT_INPUT_FIELDS.filter((x) => x.section === section)
    .map((x) => ({ x, v: parseMeasure(form[x.key]) }))
    .filter(
      (p): p is { x: (typeof ASSESSMENT_INPUT_FIELDS)[number]; v: number } =>
        p.v !== null && !Number.isNaN(p.v),
    )
    .map(({ x, v }) => `${formatMeasure(v)} ${x.unit}`);
  return parts.length ? parts.join(' · ') : SECTION_HINT[section];
}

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
  /** Feita pela própria pessoa ("por ela") ou registrada com a equipe. */
  doneBy: 'self' | 'team' | null;
  /** O último "Lembrar". */
  remindedAt: string | null;
  createdAt: string;
}

export interface TeamAssessmentRequestList {
  counts: { pending: number; overdue: number; doneLast30: number; repeating: number };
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

/** "out", o mês do eixo do gráfico de Al-G4. */
export function assessmentMonth(ymd: string): string {
  return MONTHS[Number(ymd.slice(5, 7)) - 1] ?? '';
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

/** Os textos do pedido (Al-G3b). Sem artigo antes do nome: ele presumiria o gênero. */
export function requestCopy(requestedByName: string | null) {
  const name = requestedByName?.trim().split(/\s+/)[0];
  const from = name ? `de ${name}` : 'da equipe';
  return {
    from: `Solicitação ${from}`,
    items: `Pedidos ${from}`,
    sees: `${name || 'A equipe'} vê só o que você enviar aqui, enquanto você compartilhar Corpo.`,
    send: `Enviar para ${name || 'a equipe'}`,
  };
}

export const REQUEST_STATUS_LABEL: Record<AssessmentRequestStatus, string> = {
  PENDING: 'Pedida',
  OVERDUE: 'Atrasada',
  DONE: 'Feita',
  CANCELLED: 'Cancelada',
};

export const PERFORMER_LABEL: Record<AssessmentPerformer, string> = {
  MEMBER: 'Pode fazer sozinho',
  TEAM: 'Com a equipe',
};

/** O status na tabela do painel (Pn-17): "agendada" é o pedido em que a equipe faz junto. */
export function teamStatusLabel(r: Pick<TeamAssessmentRequest, 'status' | 'performer'>): {
  label: string;
  tone: ChipTone;
} {
  if (r.status === 'DONE') return { label: 'feita', tone: 'ok' };
  if (r.status === 'OVERDUE') return { label: 'atrasada', tone: 'danger' };
  if (r.status === 'CANCELLED') return { label: 'cancelada', tone: 'muted' };
  return r.performer === 'TEAM'
    ? { label: 'agendada', tone: 'info' }
    : { label: 'pendente', tone: 'warn' };
}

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

/** Medidas em que subir é bom (Al-G4): braço, massa magra e os testes. */
const UP_IS_GOOD = new Set([
  'armCm',
  'thighCm',
  'calfCm',
  'bioLeanMassKg',
  'jumpCm',
  'pushups',
  'plankSeconds',
]);

/** O tom da diferença: verde quando foi na direção boa, âmbar na outra, neutro sem diferença. */
export function compareDiffTone(row: Pick<CompareRow, 'key' | 'diff'>): 'ok' | 'warn' | 'neutral' {
  if (row.diff === null || row.diff === 0 || row.key.startsWith('custom:')) return 'neutral';
  const up = row.diff > 0;
  return up === UP_IS_GOOD.has(row.key) ? 'ok' : 'warn';
}

/** A diferença curta da tabela de Al-G4, sem a unidade: "−2,8", "+1,5". */
export function compareDiffShort(row: Pick<CompareRow, 'diff'>): string {
  if (row.diff === null) return '—';
  const sign = row.diff > 0 ? '+' : row.diff < 0 ? '−' : '';
  return `${sign}${formatMeasure(Math.abs(row.diff))}`;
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

/** As seções com ao menos um campo preenchido. O contador N/5 conta só as de `BODY_SECTIONS`. */
export function filledFormSections(form: AssessmentForm): AssessmentSection[] {
  return ASSESSMENT_SECTIONS.filter((s) =>
    ASSESSMENT_INPUT_FIELDS.some((x) => x.section === s && parseMeasure(form[x.key]) !== null),
  );
}

/**
 * "N/3" do pedido (Al-G3b): cada seção pedida conta uma, os testes contam um
 * por teste (são linhas no bloco), e cada métrica própria conta uma.
 */
export function requestedProgress(
  r: Pick<AssessmentRequest, 'sections' | 'customMetrics'>,
  form: AssessmentForm,
  custom: Record<string, string>,
): { done: number; total: number } {
  const filled = new Set(filledFormSections(form));
  const body = r.sections.filter((s) => s !== 'TESTS');
  const tests = r.sections.includes('TESTS') ? requestedRows(r) : [];
  const done =
    body.filter((s) => filled.has(s)).length +
    tests.filter((t) => parseMeasure(form[t.key]) !== null).length +
    r.customMetrics.filter((m) => parseMeasure(custom[m.id]) !== null).length;
  return { done, total: body.length + tests.length + r.customMetrics.length };
}

/** As linhas de teste do bloco pedido (Al-G3b): salto, flexões e prancha. */
export function requestedRows(
  r: Pick<AssessmentRequest, 'sections'>,
): Array<AssessmentField & { key: AssessmentInputKey }> {
  return r.sections.includes('TESTS')
    ? ASSESSMENT_INPUT_FIELDS.filter((x) => x.section === 'TESTS')
    : [];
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
  remind: (groupId: string, requestId: string) =>
    apiFetch<{ ok: true }>(
      `/api/groups/${groupId}/assessments/requests/${requestId}/remind`,
      json('POST'),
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
