import { apiFetch } from './http';
import type { ChipTone } from './seats-panel';

/**
 * Questionários da equipe (#391): o aluno responde uma pergunta por vez
 * (Al-S7 a S7e) e a equipe monta, envia e vê quem respondeu (Pn-29 e Pn-29b).
 * Textos e regras de tela, iguais na web e no app. Quem decide quem lê a
 * resposta é a API: só quem pediu.
 */

// ---------------------------------------------------------------- tipos

export type QuestionType = 'TEXT' | 'CHOICE' | 'SCALE' | 'NUMBER' | 'YES_NO';
export type QuestionnaireRecurrence = 'NONE' | 'WEEKLY' | 'MONTHLY';
export type AnswerValue = string | number | boolean;
export type QuestionnaireAnswers = Record<string, AnswerValue>;
export type ResponseStatus = 'PENDING' | 'DRAFT' | 'SUBMITTED' | 'SKIPPED';

export interface SnapshotQuestion {
  id: string;
  type: QuestionType;
  text: string;
  required: boolean;
  options: string[];
  minLabel: string | null;
  maxLabel: string | null;
  unit: string | null;
  alertOnYes: boolean;
}

/** Um pedido em aberto ("Para fazer", Hoje e Para você). */
export interface PendingQuestionnaire {
  responseId: string;
  questionnaireId: string;
  title: string;
  intro: string | null;
  groupId: string;
  groupName: string;
  fromName: string | null;
  sentAt: string;
  dueAt: string | null;
  overdue: boolean;
  status: 'PENDING' | 'DRAFT';
  questionCount: number;
  answeredCount: number;
}

export interface QuestionnaireForm {
  responseId: string;
  questionnaireId: string;
  title: string;
  intro: string | null;
  groupId: string;
  groupName: string;
  fromName: string | null;
  sentAt: string;
  dueAt: string | null;
  overdue: boolean;
  status: ResponseStatus;
  late: boolean;
  submittedAt: string | null;
  visibleToAuthorOnly: boolean;
  recurrence: QuestionnaireRecurrence;
  nextAt: string | null;
  questions: SnapshotQuestion[];
  answers: QuestionnaireAnswers;
}

/** O questionário ligado ao plano, no fim do treino (Al-T5b). */
export interface PostWorkoutQuestionnaire {
  questionnaireId: string;
  title: string;
  askedBy: string;
  visibleToAuthorOnly: boolean;
  planTitle: string;
  questions: SnapshotQuestion[];
  response: { status: 'SUBMITTED' | 'SKIPPED'; answers: QuestionnaireAnswers } | null;
}

export interface QuestionInput {
  type: QuestionType;
  text: string;
  required?: boolean;
  options?: string[];
  minLabel?: string | null;
  maxLabel?: string | null;
  unit?: string | null;
  alertOnYes?: boolean;
}

export interface QuestionnaireInput {
  templateKey?: string;
  title?: string;
  intro?: string | null;
  recurrence?: QuestionnaireRecurrence;
  linkedPlanId?: string | null;
  visibleToAuthorOnly?: boolean;
  dueDays?: number;
  questions?: QuestionInput[];
}

export interface QuestionnaireStats {
  sent: number;
  answered: number;
  draft: number;
  pending: number;
  late: number;
}

export interface QuestionnaireListItem {
  id: string;
  title: string;
  templateKey: string | null;
  recurrence: QuestionnaireRecurrence;
  questionCount: number;
  linkedPlan: { id: string; title: string } | null;
  authorName: string | null;
  mine: boolean;
  status: 'DRAFT' | 'SENT';
  lastSentAt: string | null;
  stats: QuestionnaireStats | null;
  updatedAt: string;
}

export interface QuestionnaireView {
  id: string;
  title: string;
  intro: string | null;
  templateKey: string | null;
  recurrence: QuestionnaireRecurrence;
  linkedPlan: { id: string; title: string } | null;
  visibleToAuthorOnly: boolean;
  dueDays: number;
  authorName: string | null;
  mine: boolean;
  canEdit: boolean;
  status: 'DRAFT' | 'SENT';
  questions: (Required<Omit<QuestionInput, 'options'>> & {
    id: string;
    position: number;
    options: string[];
  })[];
  updatedAt: string;
}

export interface QuestionnaireTemplateView {
  key: string;
  title: string;
  description: string;
  recurrence: QuestionnaireRecurrence;
  questionCount: number;
  /** As perguntas do modelo, para o "Usar modelo" do construtor. */
  questions: QuestionInput[];
}

export interface ResponsePersonRow {
  responseId: string;
  membershipId: string | null;
  name: string;
  status: ResponseStatus;
  late: boolean;
  submittedAt: string | null;
  remindedAt: string | null;
}

export interface QuestionnaireResponses {
  questionnaireId: string;
  reminderAfterDays: number;
  dispatches: {
    id: string;
    sentAt: string;
    dueAt: string | null;
    nextAt: string | null;
    trigger: string;
    stats: QuestionnaireStats;
    people: ResponsePersonRow[];
  }[];
  postWorkout: (ResponsePersonRow & { sentAt: string })[];
}

export interface ResponseAnswers {
  responseId: string;
  status: ResponseStatus;
  late: boolean;
  alert: boolean;
  sentAt: string;
  dueAt: string | null;
  submittedAt: string | null;
  questions: SnapshotQuestion[];
  answers: QuestionnaireAnswers;
}

export interface ResponseDetail extends ResponseAnswers {
  questionnaireId: string;
  title: string;
  person: { membershipId: string; name: string };
  history: ResponseAnswers[];
}

export interface MemberQuestionnaires {
  items: (ResponseAnswers & { questionnaireId: string; title: string })[];
}

// ---------------------------------------------------------------- API

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** O lado de quem responde. */
export const questionnairesApi = {
  pending: () => apiFetch<PendingQuestionnaire[]>('/api/questionnaires/pending'),
  get: (responseId: string) =>
    apiFetch<QuestionnaireForm>(`/api/questionnaires/responses/${responseId}`),
  saveDraft: (responseId: string, answers: QuestionnaireAnswers) =>
    apiFetch<QuestionnaireForm>(
      `/api/questionnaires/responses/${responseId}`,
      json('PUT', { answers }),
    ),
  submit: (responseId: string, answers?: QuestionnaireAnswers) =>
    apiFetch<QuestionnaireForm>(
      `/api/questionnaires/responses/${responseId}/submit`,
      json('POST', answers ? { answers } : {}),
    ),
  answerPostWorkout: (
    sessionId: string,
    body: { questionnaireId: string; answers?: QuestionnaireAnswers; skipped?: boolean },
  ) =>
    apiFetch<PostWorkoutQuestionnaire>(
      `/api/questionnaires/sessions/${sessionId}`,
      json('POST', body),
    ),
};

const base = (groupId: string) => `/api/groups/${groupId}/questionnaires`;

/** O lado da equipe (Pn-29 e Pn-29b). */
export const questionnairesPanelApi = {
  list: (groupId: string) => apiFetch<QuestionnaireListItem[]>(base(groupId)),
  templates: (groupId: string) =>
    apiFetch<QuestionnaireTemplateView[]>(`${base(groupId)}/templates`),
  recipients: (groupId: string) =>
    apiFetch<{ recipients: { membershipId: string; name: string; accompaniedByMe: boolean }[] }>(
      `${base(groupId)}/recipients`,
    ),
  create: (groupId: string, input: QuestionnaireInput) =>
    apiFetch<QuestionnaireView>(base(groupId), json('POST', input)),
  get: (groupId: string, id: string) => apiFetch<QuestionnaireView>(`${base(groupId)}/${id}`),
  update: (groupId: string, id: string, input: QuestionnaireInput) =>
    apiFetch<QuestionnaireView>(`${base(groupId)}/${id}`, json('PATCH', input)),
  remove: (groupId: string, id: string) =>
    apiFetch<{ removed: true }>(`${base(groupId)}/${id}`, { method: 'DELETE' }),
  send: (groupId: string, id: string, membershipIds: string[], dueDays?: number) =>
    apiFetch<{ dispatchId: string; sent: number; dueAt: string; nextAt: string | null }>(
      `${base(groupId)}/${id}/send`,
      json('POST', { membershipIds, ...(dueDays ? { dueDays } : {}) }),
    ),
  responses: (groupId: string, id: string) =>
    apiFetch<QuestionnaireResponses>(`${base(groupId)}/${id}/responses`),
  response: (groupId: string, id: string, responseId: string) =>
    apiFetch<ResponseDetail>(`${base(groupId)}/${id}/responses/${responseId}`),
  member: (groupId: string, membershipId: string) =>
    apiFetch<MemberQuestionnaires>(`/api/groups/${groupId}/members/${membershipId}/questionnaires`),
};

// ---------------------------------------------------------------- responder

const firstName = (n: string | null | undefined) => (n ? (n.trim().split(/\s+/)[0] ?? n) : '');

export function questionCounter(index: number, total: number): string {
  return `Pergunta ${index + 1} de ${total}`;
}

export function isAnswered(
  q: Pick<SnapshotQuestion, 'id'>,
  answers: QuestionnaireAnswers,
): boolean {
  const v = answers[q.id];
  if (v === undefined || v === null) return false;
  return typeof v === 'string' ? v.trim().length > 0 : true;
}

/** "Próxima": a obrigatória precisa de resposta; a opcional passa em branco. */
export function canGoNext(q: SnapshotQuestion, answers: QuestionnaireAnswers): boolean {
  return !q.required || isAnswered(q, answers);
}

/** Onde retomar: a primeira sem resposta; tudo respondido, a última. */
export function firstUnanswered(
  questions: readonly SnapshotQuestion[],
  answers: QuestionnaireAnswers,
): number {
  const i = questions.findIndex((q) => !isAnswered(q, answers));
  return i === -1 ? Math.max(0, questions.length - 1) : i;
}

/** Só as respondidas, sem texto em branco: o que vai para a API. */
export function cleanForSend(
  questions: readonly SnapshotQuestion[],
  answers: QuestionnaireAnswers,
): QuestionnaireAnswers {
  const out: QuestionnaireAnswers = {};
  for (const q of questions) {
    if (!isAnswered(q, answers)) continue;
    const v = answers[q.id]!;
    out[q.id] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}

/** "Só Helena vê. Respostas de saúde não entram em relatório de grupo." (Al-S7b). */
export function questionnaireAudience(
  f: Pick<QuestionnaireForm, 'fromName' | 'visibleToAuthorOnly'>,
): string {
  const quem = firstName(f.fromName) || 'Quem pediu';
  const ve = f.visibleToAuthorOnly ? `Só ${quem} vê` : `${quem} e a equipe que acompanha você veem`;
  return `${ve}. Respostas de saúde não entram em relatório de grupo.`;
}

/** O rodapé de cada pergunta (Al-S7): curto, embaixo do "Próxima". */
export function answerFootnote(
  f: Pick<QuestionnaireForm, 'fromName' | 'visibleToAuthorOnly'>,
): string {
  const quem = firstName(f.fromName) || 'Quem pediu';
  return f.visibleToAuthorOnly
    ? `Só ${quem} vê suas respostas`
    : `${quem} e a equipe que acompanha você veem suas respostas`;
}

/** "Helena · todo mês": quem pediu e a recorrência, no topo (Al-S7). */
export function questionnaireHeaderLine(
  f: Pick<QuestionnaireForm, 'fromName' | 'recurrence'>,
): string {
  const rec =
    f.recurrence === 'WEEKLY' ? 'toda semana' : f.recurrence === 'MONTHLY' ? 'todo mês' : null;
  return [firstName(f.fromName) || null, rec].filter(Boolean).join(' · ');
}

const EYEBROW: Record<QuestionType, string> = {
  SCALE: 'Escala',
  CHOICE: 'Escolha',
  YES_NO: 'Sim ou não',
  NUMBER: 'Número',
  TEXT: 'Texto',
};

/** "Escala · obrigatória", acima da pergunta (Al-S7). */
export function questionEyebrow(q: Pick<SnapshotQuestion, 'type' | 'required'>): string {
  return `${EYEBROW[q.type]} · ${q.required ? 'obrigatória' : 'opcional'}`;
}

const NUM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/** A resposta como a equipe vê, no resumo (Al-S7b). */
export function answerLabel(q: SnapshotQuestion, v: AnswerValue | undefined): string {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return 'Sem resposta';
  if (q.type === 'YES_NO') return v === true ? 'Sim' : 'Não';
  if (q.type === 'SCALE') return `${String(v)} de 5`;
  if (q.type === 'NUMBER' && typeof v === 'number') {
    return q.unit ? `${NUM.format(v)} ${q.unit}` : NUM.format(v);
  }
  return String(v);
}

export function summaryRows(
  questions: readonly SnapshotQuestion[],
  answers: QuestionnaireAnswers,
): { index: number; id: string; question: string; answer: string; required: boolean }[] {
  return questions.map((q, index) => ({
    index,
    id: q.id,
    question: q.text,
    answer: answerLabel(q, answers[q.id]),
    required: q.required,
  }));
}

export function sentConfirmation(f: Pick<QuestionnaireForm, 'fromName'>): string {
  return `Enviado para ${firstName(f.fromName) || 'a equipe'}`;
}

/** "Helena recebe um aviso e pode comentar a resposta." (Al-S7c). */
export function sentBody(f: Pick<QuestionnaireForm, 'fromName'>): string {
  return `${firstName(f.fromName) || 'A equipe'} recebe um aviso e pode comentar a resposta.`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "7 dez", no fuso da pessoa. */
export function shortDate(iso: string, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    day: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date(iso));
  const dia = parts.find((p) => p.type === 'day')?.value ?? '';
  const mes = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  return `${Number(dia)} ${MESES[mes - 1] ?? ''}`;
}

/** "Recorrente · próximo em 7 dez" (Al-S7c); nulo sem recorrência. */
export function nextRecurrenceLine(
  f: Pick<QuestionnaireForm, 'recurrence' | 'nextAt'>,
  tz: string,
): string | null {
  if (f.recurrence === 'NONE' || !f.nextAt) return null;
  return `Recorrente · próximo em ${shortDate(f.nextAt, tz)}`;
}

/** "Este questionário fechou em 10 nov. Ainda dá para responder; Helena vê que chegou depois." (Al-S7d). */
export function overdueLine(f: Pick<QuestionnaireForm, 'dueAt' | 'fromName'>, tz: string): string {
  const quando = f.dueAt ? ` em ${shortDate(f.dueAt, tz)}` : '';
  const quem = firstName(f.fromName) || 'a equipe';
  return `Este questionário fechou${quando}. Ainda dá para responder; ${quem} vê que chegou depois.`;
}

export const QUESTIONNAIRE_COPY = {
  next: 'Próxima',
  back: 'Voltar',
  review: 'Conferir',
  reviewTitle: 'Confira antes de enviar',
  edit: 'Editar',
  draftAuto: 'salva sozinho',
  draftSaved: 'rascunho salvo',
  overdueTitle: 'Prazo encerrado',
  offline: 'Sem conexão: rascunho salvo no celular, envia quando voltar',
  offlineTitle: 'Sem conexão',
  offlineBody: 'Rascunho salvo no celular. Envia quando voltar.',
  answerAnyway: 'Responder mesmo assim',
  notNow: 'Agora não',
  backToToday: 'Voltar para Hoje',
  alreadySent: 'Você já enviou este questionário.',
  skip: 'Pular',
} as const;

/**
 * O rascunho guardado no aparelho (Al-S7e) contra o do servidor: vale o mais
 * novo. Sem cópia local, o do servidor.
 */
export function mergeOfflineDraft(
  server: { answers: QuestionnaireAnswers; updatedAt?: string | null },
  local: { answers: QuestionnaireAnswers; savedAt: string } | null,
): QuestionnaireAnswers {
  if (!local) return server.answers;
  if (!server.updatedAt) return local.answers;
  return Date.parse(local.savedAt) > Date.parse(server.updatedAt) ? local.answers : server.answers;
}

/** O que o aparelho guarda por pedido, enquanto não envia. */
export interface OfflineQuestionnaireDraft {
  answers: QuestionnaireAnswers;
  savedAt: string;
  /** O aluno tocou "Enviar" sem conexão: envia sozinho quando voltar. */
  submitPending: boolean;
}

export function parseOfflineDrafts(raw: string | null): Record<string, OfflineQuestionnaireDraft> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    const out: Record<string, OfflineQuestionnaireDraft> = {};
    for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
      const x = d as Partial<OfflineQuestionnaireDraft>;
      if (x && typeof x.savedAt === 'string' && typeof x.answers === 'object' && x.answers) {
        out[k] = {
          answers: x.answers,
          savedAt: x.savedAt,
          submitPending: x.submitPending === true,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------- pós-treino

/** "Perguntas da Helena" (Al-T5b). */
export function postWorkoutTitle(q: Pick<PostWorkoutQuestionnaire, 'askedBy'>): string {
  const quem = firstName(q.askedBy);
  return quem ? `Perguntas da ${quem}` : 'Perguntas da equipe';
}

/** "Só a Helena vê as respostas · depois de cada treino do Inferior v2". */
export function postWorkoutAudience(
  q: Pick<PostWorkoutQuestionnaire, 'askedBy' | 'visibleToAuthorOnly' | 'planTitle'>,
): string {
  const quem = firstName(q.askedBy) || 'quem pediu';
  const ve = q.visibleToAuthorOnly
    ? `Só ${quem} vê as respostas`
    : `${quem} e a equipe que acompanha você veem as respostas`;
  return q.planTitle ? `${ve} · depois de cada treino do ${q.planTitle}` : ve;
}

/** "Respostas enviadas para a Helena" / "Perguntas puladas · a Helena vê só que você pulou". */
export function postWorkoutDoneMessage(
  skipped: boolean,
  q: Pick<PostWorkoutQuestionnaire, 'askedBy'>,
): string {
  const quem = firstName(q.askedBy);
  if (skipped)
    return quem ? `Perguntas puladas · ${quem} vê só que você pulou` : 'Perguntas puladas';
  return quem ? `Respostas enviadas para ${quem}` : 'Respostas enviadas';
}

// ---------------------------------------------------------------- painel

export const QUESTION_TYPE_OPTIONS: { type: QuestionType; label: string; hint: string }[] = [
  { type: 'SCALE', label: 'Escala', hint: 'De 1 a 5' },
  { type: 'CHOICE', label: 'Escolha', hint: 'Uma opção' },
  { type: 'YES_NO', label: 'Sim ou não', hint: 'Pode avisar a equipe' },
  { type: 'NUMBER', label: 'Número', hint: 'Com unidade' },
  { type: 'TEXT', label: 'Texto', hint: 'Resposta livre' },
];

export function questionTypeLabel(type: QuestionType): string {
  return QUESTION_TYPE_OPTIONS.find((t) => t.type === type)?.label ?? type;
}

/**
 * Pn-29. "Todo mês" é o mesmo dia do mês seguinte (decisão da #391), e não
 * "a cada 30 dias" como a prancha: o check-in de 7 nov volta em 7 dez.
 */
export const RECURRENCE_OPTIONS: { value: QuestionnaireRecurrence; label: string }[] = [
  { value: 'NONE', label: 'Uma vez' },
  { value: 'WEEKLY', label: 'Toda semana' },
  { value: 'MONTHLY', label: 'Todo mês' },
];

export function recurrenceLabel(r: QuestionnaireRecurrence): string {
  return RECURRENCE_OPTIONS.find((o) => o.value === r)?.label ?? r;
}

export type DraftQuestion = Required<Omit<QuestionInput, 'options'>> & { options: string[] };

export function emptyQuestion(type: QuestionType): DraftQuestion {
  return {
    type,
    text: '',
    required: false,
    options: type === 'CHOICE' ? ['', ''] : [],
    minLabel: type === 'SCALE' ? 'muito mal' : null,
    maxLabel: type === 'SCALE' ? 'muito bem' : null,
    unit: null,
    alertOnYes: false,
  };
}

/** Sobe (-1) ou desce (+1) uma pergunta; nas pontas, fica. */
export function moveQuestion<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return [...list];
  const out = [...list];
  [out[index], out[to]] = [out[to]!, out[index]!];
  return out;
}

export function questionnaireDraftErrors(d: {
  title: string;
  questions: readonly DraftQuestion[];
}): string[] {
  const erros: string[] = [];
  if (!d.title.trim()) erros.push('Dê um nome ao questionário.');
  if (d.questions.length === 0) erros.push('Adicione pelo menos uma pergunta.');
  d.questions.forEach((q, i) => {
    if (!q.text.trim()) erros.push(`A pergunta ${i + 1} está vazia.`);
    if (q.type === 'CHOICE' && q.options.filter((o) => o.trim()).length < 2) {
      erros.push(`A pergunta ${i + 1} precisa de pelo menos 2 opções.`);
    }
  });
  return erros;
}

/** O que vai para a API: sem opções vazias. */
export function questionDraftToInput(q: DraftQuestion): QuestionInput {
  return {
    ...q,
    text: q.text.trim(),
    options: q.type === 'CHOICE' ? q.options.map((o) => o.trim()).filter(Boolean) : [],
  };
}

export function responseStatusLabel(r: { status: ResponseStatus; late: boolean }): {
  label: string;
  tone: ChipTone;
} {
  if (r.status === 'SUBMITTED') {
    return r.late
      ? { label: 'Respondeu · atrasado', tone: 'warn' }
      : { label: 'Respondeu', tone: 'ok' };
  }
  if (r.status === 'DRAFT') return { label: 'Rascunho', tone: 'info' };
  if (r.status === 'SKIPPED') return { label: 'Pulou', tone: 'muted' };
  return { label: 'Não abriu', tone: 'muted' };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "Enviado a 4 alunos · 2 responderam · 1 em rascunho · 1 não abriu" (Pn-29b). */
export function questionnaireStatsLine(s: QuestionnaireStats): string {
  return [
    `Enviado a ${plural(s.sent, 'aluno', 'alunos')}`,
    s.answered ? `${s.answered} ${s.answered === 1 ? 'respondeu' : 'responderam'}` : null,
    s.draft ? `${s.draft} em rascunho` : null,
    s.pending ? `${s.pending} não ${s.pending === 1 ? 'abriu' : 'abriram'}` : null,
    s.late ? plural(s.late, 'atrasado', 'atrasados') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
