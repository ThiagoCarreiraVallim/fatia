import { BadRequestException } from '@nestjs/common';

/**
 * Regras puras dos questionários (#391): as perguntas que a equipe monta, o
 * retrato que cada envio leva, a conferência das respostas, o prazo e a
 * recorrência. Sem Prisma e sem request: o service chama daqui, e as tools MCP
 * passam pelo service.
 */

export type QuestionKind = 'TEXT' | 'CHOICE' | 'SCALE' | 'NUMBER' | 'YES_NO';
export type Recurrence = 'NONE' | 'WEEKLY' | 'MONTHLY';

export const QUESTION_KINDS: readonly QuestionKind[] = [
  'TEXT',
  'CHOICE',
  'SCALE',
  'NUMBER',
  'YES_NO',
];

export const QUESTIONNAIRE_LIMITS = {
  title: 80,
  intro: 300,
  questions: 30,
  questionText: 200,
  options: 8,
  optionText: 60,
  label: 30,
  unit: 12,
  textAnswer: 1000,
  /** Número digitado: de −1 milhão a 1 milhão. */
  number: 1_000_000,
  dueDaysMin: 1,
  dueDaysMax: 30,
  /** A escala é sempre de 1 a 5 (Al-S7: "muito mal" a "muito bem"). */
  scaleMin: 1,
  scaleMax: 5,
} as const;

export interface QuestionInput {
  type: QuestionKind;
  text: string;
  required?: boolean;
  options?: string[];
  minLabel?: string | null;
  maxLabel?: string | null;
  unit?: string | null;
  alertOnYes?: boolean;
}

/** A linha de `QuestionnaireQuestion`, sem os ids. */
export interface QuestionRow {
  position: number;
  type: QuestionKind;
  text: string;
  required: boolean;
  options: string[];
  minLabel: string | null;
  maxLabel: string | null;
  unit: string | null;
  alertOnYes: boolean;
}

export interface SnapshotQuestion {
  id: string;
  type: QuestionKind;
  text: string;
  required: boolean;
  options: string[];
  minLabel: string | null;
  maxLabel: string | null;
  unit: string | null;
  alertOnYes: boolean;
}

export interface QuestionsSnapshot {
  version: 1;
  questions: SnapshotQuestion[];
}

export type AnswerValue = string | number | boolean;
export type Answers = Record<string, AnswerValue>;

const bad = (msg: string) => new BadRequestException(msg);

function cleanText(v: unknown, max: number, what: string): string {
  if (typeof v !== 'string') throw bad(`${what} precisa ser texto.`);
  const t = v.trim();
  if (t.length > max) throw bad(`${what} passa de ${max} caracteres.`);
  return t;
}

function optionalText(v: unknown, max: number, what: string): string | null {
  if (v === undefined || v === null) return null;
  return cleanText(v, max, what) || null;
}

/** As perguntas do construtor, conferidas e na ordem em que vieram. */
export function normalizeQuestions(input: readonly QuestionInput[]): QuestionRow[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw bad('O questionário precisa de pelo menos uma pergunta.');
  }
  if (input.length > QUESTIONNAIRE_LIMITS.questions) {
    throw bad(`Até ${QUESTIONNAIRE_LIMITS.questions} perguntas por questionário.`);
  }
  return input.map((q, position) => {
    if (!QUESTION_KINDS.includes(q.type)) throw bad('Tipo de pergunta desconhecido.');
    const text = cleanText(q.text, QUESTIONNAIRE_LIMITS.questionText, 'A pergunta');
    if (!text) throw bad(`A pergunta ${position + 1} está vazia.`);
    let options: string[] = [];
    if (q.type === 'CHOICE') {
      options = (q.options ?? []).map((o: string) =>
        cleanText(o, QUESTIONNAIRE_LIMITS.optionText, 'A opção'),
      );
      options = options.filter(Boolean);
      if (options.length < 2 || options.length > QUESTIONNAIRE_LIMITS.options) {
        throw bad(
          `A pergunta ${position + 1} precisa de 2 a ${QUESTIONNAIRE_LIMITS.options} opções.`,
        );
      }
      const vistas = new Set(options.map((o) => o.toLocaleLowerCase('pt-BR')));
      if (vistas.size !== options.length) {
        throw bad(`A pergunta ${position + 1} tem opção repetida.`);
      }
    }
    const scale = q.type === 'SCALE';
    return {
      position,
      type: q.type,
      text,
      required: q.required === true,
      options,
      minLabel: scale ? optionalText(q.minLabel, QUESTIONNAIRE_LIMITS.label, 'O rótulo') : null,
      maxLabel: scale ? optionalText(q.maxLabel, QUESTIONNAIRE_LIMITS.label, 'O rótulo') : null,
      unit:
        q.type === 'NUMBER' ? optionalText(q.unit, QUESTIONNAIRE_LIMITS.unit, 'A unidade') : null,
      alertOnYes: q.type === 'YES_NO' && q.alertOnYes === true,
    };
  });
}

/** O retrato que o envio leva: as perguntas de hoje, com os ids delas. */
export function buildSnapshot(
  questions: readonly (Partial<SnapshotQuestion> &
    Pick<SnapshotQuestion, 'id' | 'type' | 'text'>)[],
): QuestionsSnapshot {
  return {
    version: 1,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type,
      text: q.text,
      required: q.required === true,
      options: q.options ?? [],
      minLabel: q.minLabel ?? null,
      maxLabel: q.maxLabel ?? null,
      unit: q.unit ?? null,
      alertOnYes: q.alertOnYes === true,
    })),
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lê o retrato do banco. Versão desconhecida vira questionário sem pergunta, nunca 500. */
export function readSnapshot(json: unknown): QuestionsSnapshot {
  if (!isRecord(json) || json.version !== 1 || !Array.isArray(json.questions)) {
    return { version: 1, questions: [] };
  }
  const questions = json.questions.filter(
    (q): q is SnapshotQuestion =>
      isRecord(q) &&
      typeof q.id === 'string' &&
      typeof q.text === 'string' &&
      QUESTION_KINDS.includes(q.type as QuestionKind),
  );
  return buildSnapshot(questions);
}

/** Lê as respostas gravadas (o JSON do banco), sem conferir de novo. */
export function readAnswers(json: unknown): Answers {
  if (!isRecord(json)) return {};
  const out: Answers = {};
  for (const [k, v] of Object.entries(json)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

function cleanValue(q: SnapshotQuestion, v: unknown, n: number): AnswerValue | null {
  if (v === null || v === undefined) return null;
  const err = (m: string) => bad(`Pergunta ${n}: ${m}`);
  switch (q.type) {
    case 'TEXT': {
      if (typeof v !== 'string') throw err('a resposta precisa ser texto.');
      const t = v.trim();
      if (t.length > QUESTIONNAIRE_LIMITS.textAnswer) {
        throw err(`até ${QUESTIONNAIRE_LIMITS.textAnswer} caracteres.`);
      }
      return t || null;
    }
    case 'CHOICE': {
      if (typeof v !== 'string' || !q.options.includes(v)) throw err('escolha uma das opções.');
      return v;
    }
    case 'SCALE': {
      if (
        typeof v !== 'number' ||
        !Number.isInteger(v) ||
        v < QUESTIONNAIRE_LIMITS.scaleMin ||
        v > QUESTIONNAIRE_LIMITS.scaleMax
      ) {
        throw err('escolha de 1 a 5.');
      }
      return v;
    }
    case 'NUMBER': {
      if (
        typeof v !== 'number' ||
        !Number.isFinite(v) ||
        Math.abs(v) > QUESTIONNAIRE_LIMITS.number
      ) {
        throw err('digite um número.');
      }
      return v;
    }
    case 'YES_NO': {
      if (typeof v !== 'boolean') throw err('responda sim ou não.');
      return v;
    }
  }
}

/**
 * Confere as respostas contra o retrato do envio: chave de pergunta que não
 * existe sai, resposta vazia sai, tipo errado é 400. No envio final (`final`),
 * toda obrigatória precisa de resposta; as opcionais podem ficar em branco.
 */
export function cleanAnswers(
  snapshot: QuestionsSnapshot,
  answers: unknown,
  opts: { final: boolean },
): Answers {
  const raw = isRecord(answers) ? answers : {};
  const out: Answers = {};
  snapshot.questions.forEach((q, i) => {
    const v = cleanValue(q, raw[q.id], i + 1);
    if (v !== null) out[q.id] = v;
    else if (opts.final && q.required) {
      throw bad(`A pergunta ${i + 1} é obrigatória.`);
    }
  });
  return out;
}

export function answeredCount(snapshot: QuestionsSnapshot, answers: Answers): number {
  return snapshot.questions.filter((q) => answers[q.id] !== undefined).length;
}

/** Algum sim/não de alerta (a dor) respondido "Sim". */
export function hasAlert(snapshot: QuestionsSnapshot, answers: Answers): boolean {
  return snapshot.questions.some((q) => q.alertOnYes && answers[q.id] === true);
}

const DIA_MS = 86_400_000;

export function dueAtFrom(sentAt: Date, dueDays: number): Date {
  return new Date(sentAt.getTime() + dueDays * DIA_MS);
}

/**
 * O próximo envio da recorrência. Mensal é o mesmo dia do mês seguinte (o
 * "próximo em 7 dez" de um envio de 7 nov, Al-S7c), contado da âncora (dia e
 * hora do primeiro envio da série) e limitado ao fim do mês: 31 jan → 28 fev →
 * 31 mar. Calculado em UTC.
 */
export function nextOccurrence(
  from: Date,
  recurrence: Recurrence,
  anchor: Date = from,
): Date | null {
  if (recurrence === 'WEEKLY') return new Date(from.getTime() + 7 * DIA_MS);
  if (recurrence !== 'MONTHLY') return null;
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + 1;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      y,
      m,
      Math.min(anchor.getUTCDate(), ultimo),
      anchor.getUTCHours(),
      anchor.getUTCMinutes(),
      anchor.getUTCSeconds(),
      anchor.getUTCMilliseconds(),
    ),
  );
}
