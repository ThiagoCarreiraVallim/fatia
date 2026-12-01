import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipStatus, NotificationKind, Prisma } from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { firstName } from './display-name';
import {
  buildSnapshot,
  cleanAnswers,
  hasAlert,
  readAnswers,
  readSnapshot,
  type Answers,
  type Recurrence,
  type SnapshotQuestion,
} from './questionnaire-rules';
import {
  findPostWorkoutQuestionnaire,
  openQuestionnaires,
  openResponsesWhere,
  type OpenQuestionnaire,
  type PostWorkoutQuestionnaire,
} from './questionnaire-shared';

const NOT_FOUND = 'Questionnaire not found';

export interface QuestionnaireForm {
  responseId: string;
  questionnaireId: string;
  title: string;
  intro: string | null;
  groupId: string;
  groupName: string;
  /** Quem pediu: "Só a Helena vê". */
  fromName: string | null;
  sentAt: Date;
  dueAt: Date | null;
  /** Passou do prazo (Al-S7d): ainda dá para responder, e a equipe vê "atrasado". */
  overdue: boolean;
  status: 'PENDING' | 'DRAFT' | 'SUBMITTED' | 'SKIPPED';
  late: boolean;
  submittedAt: Date | null;
  /** Só quem pediu vê (o padrão), ou também a equipe que acompanha. */
  visibleToAuthorOnly: boolean;
  recurrence: Recurrence;
  /** O próximo envio da recorrência (Al-S7c, "próximo em 7 dez"). */
  nextAt: Date | null;
  questions: SnapshotQuestion[];
  answers: Answers;
}

const FORM_SELECT = {
  id: true,
  userId: true,
  status: true,
  answers: true,
  late: true,
  submittedAt: true,
  questionnaireId: true,
  groupId: true,
  group: { select: { name: true } },
  questionnaire: { select: { intro: true, recurrence: true, visibleToAuthorOnly: true } },
  dispatch: {
    select: {
      kind: true,
      title: true,
      questions: true,
      sentAt: true,
      dueAt: true,
      nextAt: true,
      authorId: true,
      visibleToAuthorOnly: true,
      author: { select: { name: true } },
    },
  },
} satisfies Prisma.QuestionnaireResponseSelect;

type FormRow = Prisma.QuestionnaireResponseGetPayload<{ select: typeof FORM_SELECT }>;

/**
 * Os questionários do lado de quem responde (#391, Al-S7 a S7e): os pedidos
 * em aberto, o formulário, o rascunho salvo a cada resposta, o envio (também
 * depois do prazo) e o pós-treino do plano ligado (Al-T5b).
 *
 * Tudo é da própria pessoa: a resposta é procurada com o `userId` de quem
 * chama, e id de outra pessoa responde como inexistente. O pedido só vale
 * enquanto quem pediu tem vínculo ativo com ela (sem ele, ninguém leria).
 */
@Injectable()
export class QuestionnaireAnswerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  pending(userId: string): Promise<OpenQuestionnaire[]> {
    return openQuestionnaires(this.prisma, userId);
  }

  async get(userId: string, responseId: string): Promise<QuestionnaireForm> {
    return this.formOf(await this.find(userId, responseId));
  }

  /** O rascunho do servidor: substitui o anterior inteiro. Depois de enviada, não muda. */
  async saveDraft(
    userId: string,
    responseId: string,
    answers: unknown,
  ): Promise<QuestionnaireForm> {
    const r = await this.findOpen(userId, responseId);
    const limpas = cleanAnswers(readSnapshot(r.dispatch.questions), answers, { final: false });
    const feito = await this.prisma.questionnaireResponse.updateMany({
      where: { id: r.id, status: { in: ['PENDING', 'DRAFT'] } },
      data: { status: 'DRAFT', answers: limpas },
    });
    if (feito.count === 0) throw new ConflictException('Este questionário já foi enviado.');
    return this.get(userId, responseId);
  }

  /**
   * Envia. As respostas vêm no corpo (o app offline manda tudo de uma vez ao
   * reconectar); sem corpo, vale o rascunho. Depois do prazo ainda envia, e a
   * resposta fica marcada como atrasada.
   */
  async submit(
    userId: string,
    responseId: string,
    answers: unknown | undefined,
    now = new Date(),
  ): Promise<QuestionnaireForm> {
    const r = await this.findOpen(userId, responseId);
    const snap = readSnapshot(r.dispatch.questions);
    const limpas = cleanAnswers(snap, answers ?? readAnswers(r.answers), { final: true });
    const late = r.dispatch.dueAt !== null && now > r.dispatch.dueAt;
    const feito = await this.prisma.questionnaireResponse.updateMany({
      where: { id: r.id, status: { in: ['PENDING', 'DRAFT'] } },
      data: {
        status: 'SUBMITTED',
        answers: limpas,
        submittedAt: now,
        late,
        alert: hasAlert(snap, limpas),
      },
    });
    if (feito.count === 0) throw new ConflictException('Este questionário já foi enviado.');
    await this.tellRequester(r, userId);
    return this.get(userId, responseId);
  }

  // ------------------------------------------------------------ pós-treino

  postWorkoutFor(
    userId: string,
    session: { id: string; planId: string | null },
  ): Promise<PostWorkoutQuestionnaire | null> {
    return findPostWorkoutQuestionnaire(this.prisma, userId, session);
  }

  /**
   * Responde (ou pula) o questionário ligado ao plano, no fim do treino. O
   * questionário do corpo precisa ser o que vale para esta sessão; responder de
   * novo troca as respostas. Cada treino respondido é um envio próprio
   * (`POST_WORKOUT`, sem prazo).
   */
  async answerPostWorkout(
    userId: string,
    sessionId: string,
    input: { questionnaireId: string; answers?: unknown; skipped?: boolean },
    now = new Date(),
  ): Promise<PostWorkoutQuestionnaire> {
    const session = await this.prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, planId: true, completedAt: true },
    });
    if (!session) throw new NotFoundException('Session not found');
    if (!session.completedAt) {
      throw new BadRequestException('Finalize o treino antes de responder as perguntas.');
    }
    const vale = await findPostWorkoutQuestionnaire(this.prisma, userId, session);
    if (!vale || vale.questionnaireId !== input.questionnaireId) {
      throw new NotFoundException(NOT_FOUND);
    }
    const skipped = input.skipped === true;
    const snap = buildSnapshot(vale.questions);
    const answers = skipped ? {} : cleanAnswers(snap, input.answers, { final: true });
    if (!skipped && Object.keys(answers).length === 0) {
      throw new BadRequestException('Responda pelo menos uma pergunta, ou toque em Pular.');
    }
    const q = await this.prisma.questionnaire.findUniqueOrThrow({
      where: { id: vale.questionnaireId },
      select: { id: true, groupId: true, authorId: true, title: true, visibleToAuthorOnly: true },
    });
    const data = {
      status: skipped ? ('SKIPPED' as const) : ('SUBMITTED' as const),
      answers,
      submittedAt: now,
      alert: !skipped && hasAlert(snap, answers),
    };
    const existente = await this.prisma.questionnaireResponse.findUnique({
      where: { sessionId },
      select: { id: true, userId: true, questionnaireId: true, dispatchId: true },
    });
    if (existente && existente.userId === userId && existente.questionnaireId === q.id) {
      await this.prisma.questionnaireResponse.update({ where: { id: existente.id }, data });
    } else {
      try {
        await this.prisma.$transaction(async (tx) => {
          // A sessão já tinha a resposta de outro questionário ligado ao plano
          // (a equipe trocou): é uma resposta por treino, a do que vale agora.
          if (existente && existente.userId === userId) {
            await tx.questionnaireDispatch.delete({ where: { id: existente.dispatchId } });
          }
          const d = await tx.questionnaireDispatch.create({
            data: {
              questionnaireId: q.id,
              groupId: q.groupId,
              authorId: q.authorId,
              kind: 'POST_WORKOUT',
              trigger: 'post_workout',
              title: q.title,
              questions: snap as unknown as Prisma.InputJsonValue,
              sentAt: session.completedAt!,
              visibleToAuthorOnly: q.visibleToAuthorOnly,
            },
            select: { id: true },
          });
          await tx.questionnaireResponse.create({
            data: {
              dispatchId: d.id,
              questionnaireId: q.id,
              groupId: q.groupId,
              userId,
              sessionId,
              ...data,
            },
          });
        });
      } catch (err) {
        // Duas chamadas ao mesmo tempo (o replay offline): a outra já criou a
        // linha deste treino; vale a resposta, sem 500.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
          throw err;
        }
        await this.prisma.questionnaireResponse.updateMany({
          where: { sessionId, userId, questionnaireId: q.id },
          data,
        });
      }
    }
    return (await findPostWorkoutQuestionnaire(this.prisma, userId, session))!;
  }

  // ------------------------------------------------------------ apoio

  private async find(userId: string, responseId: string): Promise<FormRow> {
    const r = await this.prisma.questionnaireResponse.findFirst({
      where: { id: responseId, userId },
      select: FORM_SELECT,
    });
    // Só a resposta da própria pessoa, de comunidade em que ela ainda está.
    const ativa =
      r &&
      (await this.prisma.groupMembership.findFirst({
        where: { groupId: r.groupId, userId, status: MembershipStatus.ACTIVE },
        select: { id: true },
      }));
    if (!r || !ativa) throw new NotFoundException(NOT_FOUND);
    return r;
  }

  /** O pedido em aberto: direto, sem resposta ainda, e com vínculo ativo com quem pediu. */
  private async findOpen(userId: string, responseId: string): Promise<FormRow> {
    const r = await this.find(userId, responseId);
    if (r.status === 'SUBMITTED' || r.status === 'SKIPPED') {
      throw new ConflictException('Este questionário já foi enviado.');
    }
    const where = await openResponsesWhere(this.prisma, userId);
    const aberto =
      where &&
      (await this.prisma.questionnaireResponse.findFirst({
        where: { ...where, id: r.id },
        select: { id: true },
      }));
    if (!aberto) throw new NotFoundException(NOT_FOUND);
    return r;
  }

  private formOf(r: FormRow, now = new Date()): QuestionnaireForm {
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
      status: r.status,
      late: r.late,
      submittedAt: r.submittedAt,
      visibleToAuthorOnly: r.dispatch.visibleToAuthorOnly,
      recurrence: r.questionnaire.recurrence,
      nextAt: r.dispatch.nextAt,
      questions: readSnapshot(r.dispatch.questions).questions,
      answers: readAnswers(r.answers),
    };
  }

  /** "Ela recebe aviso" (Al-S7c): quem pediu sabe que chegou, sem o conteúdo. */
  private async tellRequester(r: FormRow, userId: string): Promise<void> {
    if (!r.dispatch.authorId) return;
    const pessoa = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    this.notifications.notifyGrouped(
      r.dispatch.authorId,
      `questionnaire-answers:${r.questionnaireId}`,
      {
        kind: NotificationKind.COMMUNITY,
        title: `${firstName(pessoa?.name ?? '')} respondeu ${r.dispatch.title}`,
        body: 'Veja a resposta no painel.',
        url: `/org/${r.groupId}/questionnaires/${r.questionnaireId}`,
      },
      r.group.name,
    );
  }
}
