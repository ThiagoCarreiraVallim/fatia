import { MembershipStatus, type Prisma } from '@fatia/db';
import type { PrismaService } from '../common/prisma.service';
import { activeLinksOf } from './plan-offer-links';
import { canReceiveLink } from './permissions';
import {
  answeredCount,
  buildSnapshot,
  readAnswers,
  readSnapshot,
  type Answers,
  type QuestionsSnapshot,
} from './questionnaire-rules';

/**
 * O que o Hoje, o "Para você" e o fim do treino leem dos questionários (#391),
 * em funções soltas: `DashboardService` e `WorkoutSessionService` usam a mesma
 * regra sem depender do módulo de compartilhamento (como `plan-offer-links`).
 */

type Db = PrismaService | Prisma.TransactionClient;

/**
 * Pedido em aberto = envio direto, ainda sem resposta (ou em rascunho), de
 * quem ainda tem `ProfessionalLink` ativo com a pessoa na comunidade do envio.
 * Sem o vínculo, ninguém vai ler a resposta: o pedido some das listas.
 */
export async function openResponsesWhere(
  db: Db,
  userId: string,
): Promise<Prisma.QuestionnaireResponseWhereInput | null> {
  const links = await activeLinksOf(db, userId);
  if (links.length === 0) return null;
  return {
    userId,
    status: { in: ['PENDING', 'DRAFT'] },
    dispatch: {
      kind: 'DIRECT',
      OR: links.map((l) => ({ authorId: l.professionalId, groupId: l.groupId })),
    },
    group: { memberships: { some: { userId, status: MembershipStatus.ACTIVE } } },
  };
}

export const OPEN_RESPONSE_SELECT = {
  id: true,
  status: true,
  answers: true,
  questionnaireId: true,
  groupId: true,
  dispatch: {
    select: {
      title: true,
      questions: true,
      sentAt: true,
      dueAt: true,
      author: { select: { name: true } },
    },
  },
  group: { select: { name: true } },
  questionnaire: { select: { intro: true } },
} satisfies Prisma.QuestionnaireResponseSelect;

export interface OpenQuestionnaire {
  responseId: string;
  questionnaireId: string;
  title: string;
  intro: string | null;
  groupId: string;
  groupName: string;
  fromName: string | null;
  sentAt: Date;
  dueAt: Date | null;
  /** Passou do prazo e ainda dá para responder (Al-S7d). */
  overdue: boolean;
  status: 'PENDING' | 'DRAFT';
  questionCount: number;
  answeredCount: number;
}

type OpenRow = Prisma.QuestionnaireResponseGetPayload<{ select: typeof OPEN_RESPONSE_SELECT }>;

export function openQuestionnaireOf(r: OpenRow, now: Date): OpenQuestionnaire {
  const snap = readSnapshot(r.dispatch.questions);
  return {
    responseId: r.id,
    questionnaireId: r.questionnaireId,
    title: r.dispatch.title,
    intro: r.questionnaire.intro,
    groupId: r.groupId,
    groupName: r.group.name,
    fromName: r.dispatch.author?.name ?? null,
    sentAt: r.dispatch.sentAt,
    dueAt: r.dispatch.dueAt,
    overdue: r.dispatch.dueAt !== null && r.dispatch.dueAt < now,
    status: r.status === 'DRAFT' ? 'DRAFT' : 'PENDING',
    questionCount: snap.questions.length,
    answeredCount: answeredCount(snap, readAnswers(r.answers)),
  };
}

/** Os pedidos em aberto da pessoa, do mais antigo (o mais perto do prazo) ao mais novo. */
export async function openQuestionnaires(
  db: Db,
  userId: string,
  opts: { groupId?: string; take?: number; now?: Date } = {},
): Promise<OpenQuestionnaire[]> {
  const where = await openResponsesWhere(db, userId);
  if (!where) return [];
  const rows = await db.questionnaireResponse.findMany({
    where: { ...where, ...(opts.groupId ? { groupId: opts.groupId } : {}) },
    select: OPEN_RESPONSE_SELECT,
    orderBy: { createdAt: 'asc' },
    take: opts.take ?? 50,
  });
  const now = opts.now ?? new Date();
  return rows.map((r) => openQuestionnaireOf(r, now));
}

/** O questionário ligado ao plano, no fim do treino (Al-T5b). */
export interface PostWorkoutQuestionnaire {
  questionnaireId: string;
  title: string;
  /** Quem pediu: "Perguntas da Helena". */
  askedBy: string;
  visibleToAuthorOnly: boolean;
  /** O plano ligado: "depois de cada treino do Inferior v2". */
  planTitle: string;
  questions: QuestionsSnapshot['questions'];
  /** O que a pessoa já respondeu (ou pulou) neste treino. */
  response: { status: 'SUBMITTED' | 'SKIPPED'; answers: Answers } | null;
}

/**
 * O questionário que aparece no fim deste treino: o plano veio de um modelo da
 * biblioteca (adotado ou recebido) e a equipe ligou um questionário a esse
 * modelo. Quem pediu precisa estar ativo na comunidade, num papel que recebe
 * vínculo, e ter vínculo ativo com a pessoa; ela, ativa também. Mais de um
 * ligado ao mesmo plano: vale o mais recente.
 */
export async function findPostWorkoutQuestionnaire(
  db: Db,
  userId: string,
  session: { id: string; planId: string | null },
): Promise<PostWorkoutQuestionnaire | null> {
  if (!session.planId) return null;
  const plan = await db.workoutPlan.findFirst({
    where: { id: session.planId, userId },
    select: { fromTemplateId: true, fromOffer: { select: { sourceTemplateId: true } } },
  });
  const templateId = plan?.fromTemplateId ?? plan?.fromOffer?.sourceTemplateId ?? null;
  if (!templateId) return null;
  const candidates = await db.questionnaire.findMany({
    where: {
      linkedPlanId: templateId,
      authorId: { not: null },
      group: { memberships: { some: { userId, status: MembershipStatus.ACTIVE } } },
    },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      groupId: true,
      authorId: true,
      title: true,
      visibleToAuthorOnly: true,
      author: { select: { name: true } },
      linkedPlan: { select: { title: true } },
      questions: { orderBy: { position: 'asc' } },
    },
  });
  for (const q of candidates) {
    const author = await db.groupMembership.findUnique({
      where: { groupId_userId: { groupId: q.groupId, userId: q.authorId! } },
      select: { role: true, status: true },
    });
    if (author?.status !== MembershipStatus.ACTIVE || !canReceiveLink(author.role)) continue;
    const link = await db.professionalLink.findFirst({
      where: {
        subjectUserId: userId,
        professionalId: q.authorId!,
        groupId: q.groupId,
        revokedAt: null,
      },
      select: { id: true },
    });
    if (!link || q.questions.length === 0) continue;
    const answered = await db.questionnaireResponse.findUnique({
      where: { sessionId: session.id },
      select: { status: true, answers: true, questionnaireId: true },
    });
    return {
      questionnaireId: q.id,
      title: q.title,
      askedBy: q.author?.name ?? '',
      visibleToAuthorOnly: q.visibleToAuthorOnly,
      planTitle: q.linkedPlan?.title ?? '',
      questions: buildSnapshot(q.questions).questions,
      response:
        answered &&
        answered.questionnaireId === q.id &&
        (answered.status === 'SUBMITTED' || answered.status === 'SKIPPED')
          ? { status: answered.status, answers: readAnswers(answered.answers) }
          : null,
    };
  }
  return null;
}
