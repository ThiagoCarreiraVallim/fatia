import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  GroupRole,
  MembershipStatus,
  NotificationKind,
  PlanTemplateKind,
  Prisma,
  type QuestionnaireRecurrence,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { AccessAuditService } from './access-audit.service';
import { requireContentRole } from './content-roles';
import { firstName } from './display-name';
import { canReceiveLink, seesOnlyAccompanied } from './permissions';
import {
  buildSnapshot,
  dueAtFrom,
  nextOccurrence,
  normalizeQuestions,
  QUESTIONNAIRE_LIMITS,
  readAnswers,
  readSnapshot,
  type Answers,
  type QuestionInput,
  type QuestionRow,
  type Recurrence,
  type SnapshotQuestion,
} from './questionnaire-rules';
import { QUESTIONNAIRE_TEMPLATES, templateByKey } from './questionnaire-templates';
import { accompaniedOnly } from './team-reach';

/** O lembrete sai depois de 2 dias sem resposta (Pn-29b). */
export const REMINDER_AFTER_DAYS = 2;
const JOB_EVERY_MS = 30 * 60_000;
const DIA_MS = 86_400_000;
const FORBIDDEN = 'Só o dono e os profissionais cuidam dos questionários';
const NOT_FOUND = 'Questionnaire not found';
const RESPONSE_NOT_FOUND = 'Response not found';
const MEMBER_NOT_FOUND = 'Membership not found';
/** Quantas respostas antigas da mesma pessoa vão junto, para comparar. */
const HISTORY_LIMIT = 6;
const POST_WORKOUT_LIMIT = 30;

/** Nomes das leituras na trilha da pessoa ("Quem olhou seus dados"). */
export const QUESTIONNAIRE_ACTION = {
  read: 'read_questionnaire_response',
  member: 'list_member_questionnaires',
  queue: 'list_review_queue',
} as const;

export interface QuestionnaireInput {
  templateKey?: string;
  title?: string;
  intro?: string | null;
  recurrence?: Recurrence;
  linkedPlanId?: string | null;
  visibleToAuthorOnly?: boolean;
  dueDays?: number;
  questions?: QuestionInput[];
}

export interface QuestionnaireTemplateView {
  key: string;
  title: string;
  description: string;
  recurrence: Recurrence;
  questionCount: number;
  /** As perguntas, para o "Usar modelo" do construtor (Pn-29). */
  questions: QuestionInput[];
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
  recurrence: Recurrence;
  questionCount: number;
  linkedPlan: { id: string; title: string } | null;
  authorName: string | null;
  mine: boolean;
  /** Rascunho = nunca enviado (Pn-29); enviado = tem envio direto. */
  status: 'DRAFT' | 'SENT';
  lastSentAt: Date | null;
  /** Do último envio de quem olha; nulo quando não há. */
  stats: QuestionnaireStats | null;
  updatedAt: Date;
}

export interface QuestionnaireQuestionView extends QuestionRow {
  id: string;
}

export interface QuestionnaireView {
  id: string;
  title: string;
  intro: string | null;
  templateKey: string | null;
  recurrence: Recurrence;
  linkedPlan: { id: string; title: string } | null;
  visibleToAuthorOnly: boolean;
  dueDays: number;
  authorName: string | null;
  mine: boolean;
  canEdit: boolean;
  status: 'DRAFT' | 'SENT';
  questions: QuestionnaireQuestionView[];
  updatedAt: Date;
}

export type ResponseStatus = 'PENDING' | 'DRAFT' | 'SUBMITTED' | 'SKIPPED';

export interface ResponsePersonRow {
  responseId: string;
  membershipId: string | null;
  name: string;
  status: ResponseStatus;
  late: boolean;
  submittedAt: Date | null;
  remindedAt: Date | null;
}

export interface DispatchView {
  id: string;
  sentAt: Date;
  dueAt: Date | null;
  nextAt: Date | null;
  trigger: string;
  stats: QuestionnaireStats;
  people: ResponsePersonRow[];
}

export interface QuestionnaireResponsesView {
  questionnaireId: string;
  reminderAfterDays: number;
  /** Os envios diretos de quem olha, do mais novo ao mais velho. */
  dispatches: DispatchView[];
  /** As respostas do fim do treino do plano ligado, as mais novas. */
  postWorkout: (ResponsePersonRow & { sentAt: Date })[];
}

export interface ResponseAnswersView {
  responseId: string;
  status: ResponseStatus;
  late: boolean;
  alert: boolean;
  sentAt: Date;
  dueAt: Date | null;
  submittedAt: Date | null;
  questions: SnapshotQuestion[];
  answers: Answers;
}

export interface ResponseDetailView extends ResponseAnswersView {
  questionnaireId: string;
  title: string;
  person: { membershipId: string; name: string };
  /** As respostas anteriores da mesma pessoa a este questionário, para comparar. */
  history: ResponseAnswersView[];
}

export interface MemberQuestionnairesView {
  items: (ResponseAnswersView & { questionnaireId: string; title: string })[];
}

export interface DispatchResult {
  dispatchId: string;
  sent: number;
  dueAt: Date;
  nextAt: Date | null;
}

/** Quem recebe um envio: a pessoa e a associação dela na comunidade do envio. */
export interface DispatchRecipient {
  userId: string;
}

const RESPONSE_GATE_SELECT = {
  id: true,
  userId: true,
  groupId: true,
  status: true,
  late: true,
  alert: true,
  answers: true,
  submittedAt: true,
  questionnaireId: true,
  questionnaire: { select: { title: true } },
  dispatch: {
    select: {
      authorId: true,
      sentAt: true,
      dueAt: true,
      questions: true,
      visibleToAuthorOnly: true,
    },
  },
} satisfies Prisma.QuestionnaireResponseSelect;

type GatedResponse = Prisma.QuestionnaireResponseGetPayload<{
  select: typeof RESPONSE_GATE_SELECT;
}>;

const emptyStats = (): QuestionnaireStats => ({
  sent: 0,
  answered: 0,
  draft: 0,
  pending: 0,
  late: 0,
});

function statsOf(rows: { status: ResponseStatus; late: boolean }[]): QuestionnaireStats {
  const s = emptyStats();
  for (const r of rows) {
    s.sent += 1;
    if (r.status === 'SUBMITTED') s.answered += 1;
    else if (r.status === 'DRAFT') s.draft += 1;
    else if (r.status === 'PENDING') s.pending += 1;
    if (r.late) s.late += 1;
  }
  return s;
}

function answersView(r: {
  id: string;
  status: ResponseStatus;
  late: boolean;
  alert: boolean;
  answers: unknown;
  submittedAt: Date | null;
  dispatch: { sentAt: Date; dueAt: Date | null; questions: unknown };
}): ResponseAnswersView {
  return {
    responseId: r.id,
    status: r.status,
    late: r.late,
    alert: r.alert,
    sentAt: r.dispatch.sentAt,
    dueAt: r.dispatch.dueAt,
    submittedAt: r.submittedAt,
    questions: readSnapshot(r.dispatch.questions).questions,
    answers: readAnswers(r.answers),
  };
}

/**
 * Questionários da equipe (#391, Pn-29 e Pn-29b): montar, editar, usar modelo,
 * enviar, ver quem respondeu e ler a resposta. Também o job da recorrência e
 * do lembrete de 2 dias.
 *
 * **Papel abre a tela, quem lê a resposta é quem pediu.** `questionnaire.manage`
 * (dono e profissional) monta e envia. Enviar exige `ProfessionalLink` ativo
 * com cada pessoa, como mandar plano (#405). A resposta é dado de saúde sem
 * categoria própria: responder é consentir, para quem pediu (decisão da issue).
 * Por isso a leitura passa por `assertResponseReader`: quem pediu (ou, se o
 * questionário abrir, quem da equipe acompanha a pessoa), os dois ativos na
 * comunidade e o vínculo ainda vivo. Cada leitura, permitida ou negada, grava
 * uma linha em `ProfessionalAccessLog`. Nada daqui entra em agregado,
 * relatório ou contagem de comunidade: as contagens de um envio ("3 de 4
 * responderam") são de quem pediu, nominais, e não têm conteúdo.
 *
 * `dispatchTo` é a porta de envio que a automação (#409) vai chamar.
 */
@Injectable()
export class QuestionnaireService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QuestionnaireService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AccessAuditService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      const now = new Date();
      void this.runRecurrence(now)
        .then(() => this.sendReminders(now))
        .catch((err: unknown) =>
          this.logger.warn(
            `Job dos questionários falhou: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
    }, JOB_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // ------------------------------------------------------------ modelos

  async templates(viewerId: string, groupId: string): Promise<QuestionnaireTemplateView[]> {
    await this.requireManager(viewerId, groupId);
    return QUESTIONNAIRE_TEMPLATES.map((t) => ({
      key: t.key,
      title: t.title,
      description: t.description,
      recurrence: t.recurrence,
      questionCount: t.questions.length,
      questions: t.questions,
    }));
  }

  // ------------------------------------------------------------ construtor

  async list(viewerId: string, groupId: string): Promise<QuestionnaireListItem[]> {
    await this.requireManager(viewerId, groupId);
    const rows = await this.prisma.questionnaire.findMany({
      where: { groupId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        templateKey: true,
        recurrence: true,
        authorId: true,
        updatedAt: true,
        author: { select: { name: true } },
        linkedPlan: { select: { id: true, title: true } },
        _count: { select: { questions: true } },
        dispatches: {
          where: { kind: 'DIRECT' },
          orderBy: { sentAt: 'desc' },
          take: 1,
          select: { sentAt: true },
        },
      },
    });
    const meusUltimos = await this.prisma.questionnaireDispatch.findMany({
      where: { groupId, authorId: viewerId, kind: 'DIRECT' },
      orderBy: { sentAt: 'desc' },
      distinct: ['questionnaireId'],
      select: {
        questionnaireId: true,
        responses: { select: { status: true, late: true } },
      },
    });
    const statsDe = new Map(meusUltimos.map((d) => [d.questionnaireId, statsOf(d.responses)]));
    return rows.map((q) => ({
      id: q.id,
      title: q.title,
      templateKey: q.templateKey,
      recurrence: q.recurrence,
      questionCount: q._count.questions,
      linkedPlan: q.linkedPlan,
      authorName: q.author?.name ?? null,
      mine: q.authorId === viewerId,
      status: q.dispatches.length > 0 ? 'SENT' : 'DRAFT',
      lastSentAt: q.dispatches[0]?.sentAt ?? null,
      stats: statsDe.get(q.id) ?? null,
      updatedAt: q.updatedAt,
    }));
  }

  async create(
    viewerId: string,
    groupId: string,
    input: QuestionnaireInput,
  ): Promise<QuestionnaireView> {
    await this.requireManager(viewerId, groupId);
    const tpl = input.templateKey ? templateByKey(input.templateKey) : null;
    if (input.templateKey && !tpl) throw new BadRequestException('Modelo desconhecido.');
    const questions = normalizeQuestions(
      input.questions ?? tpl?.questions ?? [{ type: 'SCALE', text: 'Como você está?' }],
    );
    const data = await this.fields(groupId, {
      ...input,
      title: input.title ?? tpl?.title ?? 'Questionário sem nome',
      recurrence: input.recurrence ?? tpl?.recurrence ?? 'NONE',
    });
    const q = await this.prisma.questionnaire.create({
      data: {
        groupId,
        authorId: viewerId,
        templateKey: tpl?.key ?? null,
        title: data.title!,
        intro: data.intro ?? null,
        recurrence: data.recurrence ?? 'NONE',
        linkedPlanId: data.linkedPlanId ?? null,
        visibleToAuthorOnly: data.visibleToAuthorOnly ?? true,
        dueDays: data.dueDays ?? 3,
        questions: { create: questions },
      },
      select: { id: true },
    });
    return this.get(viewerId, groupId, q.id);
  }

  async get(viewerId: string, groupId: string, id: string): Promise<QuestionnaireView> {
    const role = await this.requireManager(viewerId, groupId);
    const q = await this.prisma.questionnaire.findFirst({
      where: { id, groupId },
      include: {
        author: { select: { name: true } },
        linkedPlan: { select: { id: true, title: true } },
        questions: { orderBy: { position: 'asc' } },
        _count: { select: { dispatches: { where: { kind: 'DIRECT' } } } },
      },
    });
    if (!q) throw new NotFoundException(NOT_FOUND);
    return {
      id: q.id,
      title: q.title,
      intro: q.intro,
      templateKey: q.templateKey,
      recurrence: q.recurrence,
      linkedPlan: q.linkedPlan,
      visibleToAuthorOnly: q.visibleToAuthorOnly,
      dueDays: q.dueDays,
      authorName: q.author?.name ?? null,
      mine: q.authorId === viewerId,
      canEdit: q.authorId === viewerId || role === GroupRole.OWNER,
      status: q._count.dispatches > 0 ? 'SENT' : 'DRAFT',
      questions: q.questions.map((x) => ({
        id: x.id,
        position: x.position,
        type: x.type,
        text: x.text,
        required: x.required,
        options: x.options,
        minLabel: x.minLabel,
        maxLabel: x.maxLabel,
        unit: x.unit,
        alertOnYes: x.alertOnYes,
      })),
      updatedAt: q.updatedAt,
    };
  }

  /**
   * Editar muda só os próximos envios: o que já chegou guarda o retrato dele.
   * As perguntas vêm inteiras, na ordem nova (adicionar, reordenar e remover).
   */
  async update(
    viewerId: string,
    groupId: string,
    id: string,
    input: QuestionnaireInput,
  ): Promise<QuestionnaireView> {
    const autor = await this.requireEditable(viewerId, groupId, id);
    // Quem vê as respostas é decisão de quem pede (revisão do #503): o dono
    // edita o questionário da equipe, mas não abre o que outra pessoa pediu.
    if (input.visibleToAuthorOnly !== undefined && autor !== viewerId) {
      throw new ForbiddenException('Só quem montou muda quem vê as respostas');
    }
    const data = await this.fields(groupId, input);
    const questions = input.questions ? normalizeQuestions(input.questions) : null;
    await this.prisma.$transaction([
      this.prisma.questionnaire.update({
        where: { id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.intro !== undefined ? { intro: data.intro } : {}),
          ...(data.recurrence !== undefined ? { recurrence: data.recurrence } : {}),
          ...(data.linkedPlanId !== undefined ? { linkedPlanId: data.linkedPlanId } : {}),
          ...(data.visibleToAuthorOnly !== undefined
            ? { visibleToAuthorOnly: data.visibleToAuthorOnly }
            : {}),
          ...(data.dueDays !== undefined ? { dueDays: data.dueDays } : {}),
        },
      }),
      ...(questions
        ? [
            this.prisma.questionnaireQuestion.deleteMany({ where: { questionnaireId: id } }),
            this.prisma.questionnaireQuestion.createMany({
              data: questions.map((q) => ({ ...q, questionnaireId: id })),
            }),
          ]
        : []),
      // Sem recorrência, o próximo envio já marcado não sai mais.
      ...(data.recurrence === 'NONE'
        ? [
            this.prisma.questionnaireDispatch.updateMany({
              where: { questionnaireId: id, nextAt: { not: null } },
              data: { nextAt: null },
            }),
          ]
        : []),
    ]);
    return this.get(viewerId, groupId, id);
  }

  /**
   * Apagar leva junto os envios e as respostas (é dado de saúde dado a quem
   * pediu; sem o questionário, ninguém mais lê). Do autor ou do dono.
   */
  async remove(viewerId: string, groupId: string, id: string): Promise<{ removed: true }> {
    await this.requireEditable(viewerId, groupId, id);
    await this.prisma.questionnaire.delete({ where: { id } });
    return { removed: true };
  }

  // ------------------------------------------------------------ enviar

  async send(
    viewerId: string,
    groupId: string,
    id: string,
    input: { membershipIds: string[]; dueDays?: number },
  ): Promise<DispatchResult> {
    await this.requireManager(viewerId, groupId);
    const q = await this.prisma.questionnaire.findFirst({
      where: { id, groupId },
      select: { id: true },
    });
    if (!q) throw new NotFoundException(NOT_FOUND);
    const pode = new Map(
      (await this.linkedMembers(viewerId, groupId)).map((m) => [m.id, m.userId]),
    );
    const alvos: DispatchRecipient[] = [];
    for (const mid of [...new Set(input.membershipIds)]) {
      const userId = pode.get(mid);
      // Um id que falhe barra o lote inteiro, e responde igual a inexistente.
      if (!userId) throw new NotFoundException(MEMBER_NOT_FOUND);
      alvos.push({ userId });
    }
    if (alvos.length === 0) throw new BadRequestException('Escolha para quem enviar.');
    if (input.dueDays !== undefined) this.assertDueDays(input.dueDays);
    return this.dispatchTo(id, alvos, {
      authorId: viewerId,
      trigger: 'manual',
      dueDays: input.dueDays,
    });
  }

  /**
   * A porta de envio, sem conferir papel: quem chama já conferiu (o `send`
   * acima, o job da recorrência e, depois, a automação da #409). Confere de
   * novo o que não pode faltar: quem pede ativo num papel que recebe vínculo,
   * cada pessoa ativa como membro e com vínculo ativo com quem pede. Quem não
   * passa fica de fora em silêncio (a recorrência e a automação não falham por
   * uma pessoa que saiu).
   */
  async dispatchTo(
    questionnaireId: string,
    recipients: DispatchRecipient[],
    opts: {
      authorId: string;
      trigger: 'manual' | 'recurrence' | 'automation';
      dueDays?: number;
      now?: Date;
      /** A âncora da série (recorrência); sem ela, este envio começa uma. */
      anchorAt?: Date;
    },
  ): Promise<DispatchResult> {
    const now = opts.now ?? new Date();
    const q = await this.prisma.questionnaire.findUnique({
      where: { id: questionnaireId },
      include: {
        questions: { orderBy: { position: 'asc' } },
        group: { select: { name: true } },
      },
    });
    if (!q) throw new NotFoundException(NOT_FOUND);
    const autor = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId: q.groupId, userId: opts.authorId } },
      select: { role: true, status: true, user: { select: { name: true } } },
    });
    if (autor?.status !== MembershipStatus.ACTIVE || !canReceiveLink(autor.role)) {
      throw new ForbiddenException(FORBIDDEN);
    }
    // A automação (#409) só manda o questionário de quem a criou, ou do dono
    // (como editar); a regra já confere, e aqui fica a segunda trava.
    if (
      opts.trigger === 'automation' &&
      q.authorId !== opts.authorId &&
      autor.role !== GroupRole.OWNER
    ) {
      throw new ForbiddenException(FORBIDDEN);
    }
    const linked = await this.prisma.professionalLink.findMany({
      where: {
        professionalId: opts.authorId,
        groupId: q.groupId,
        revokedAt: null,
        subjectUserId: { in: recipients.map((r) => r.userId) },
        subject: {
          memberships: {
            some: { groupId: q.groupId, status: MembershipStatus.ACTIVE, role: GroupRole.MEMBER },
          },
        },
      },
      select: { subjectUserId: true },
    });
    const userIds = [...new Set(linked.map((l) => l.subjectUserId))];
    const dueAt = dueAtFrom(now, opts.dueDays ?? q.dueDays);
    const anchorAt = opts.anchorAt ?? now;
    const nextAt = nextOccurrence(now, q.recurrence, anchorAt);
    const snapshot = buildSnapshot(q.questions);

    const dispatch = await this.prisma.$transaction(async (tx) => {
      const d = await tx.questionnaireDispatch.create({
        data: {
          questionnaireId: q.id,
          groupId: q.groupId,
          authorId: opts.authorId,
          kind: 'DIRECT',
          trigger: opts.trigger,
          title: q.title,
          questions: snapshot as unknown as Prisma.InputJsonValue,
          sentAt: now,
          dueAt,
          nextAt: userIds.length > 0 ? nextAt : null,
          visibleToAuthorOnly: q.visibleToAuthorOnly,
          anchorAt,
        },
        select: { id: true },
      });
      await tx.questionnaireResponse.createMany({
        data: userIds.map((userId) => ({
          dispatchId: d.id,
          questionnaireId: q.id,
          groupId: q.groupId,
          userId,
        })),
      });
      return d;
    });

    if (userIds.length > 0) {
      const respostas = await this.prisma.questionnaireResponse.findMany({
        where: { dispatchId: dispatch.id },
        select: { id: true, userId: true },
      });
      const quem = firstName(autor.user.name);
      for (const r of respostas) {
        this.notifications.notifyGrouped(
          r.userId,
          `questionnaire:${q.groupId}`,
          {
            kind: NotificationKind.QUESTIONNAIRE,
            title: `${quem} mandou um questionário`,
            body: q.visibleToAuthorOnly
              ? `${q.title}. Só ${quem} vê as respostas.`
              : `${q.title}. ${quem} e a equipe que acompanha você veem as respostas.`,
            url: `/questionnaires/${r.id}`,
          },
          q.group.name,
          quem,
        );
      }
    }
    return {
      dispatchId: dispatch.id,
      sent: userIds.length,
      dueAt,
      nextAt: userIds.length ? nextAt : null,
    };
  }

  // ------------------------------------------------------------ respostas

  /** Quem respondeu, por envio (Pn-29b). Sem o conteúdo: só o estado de cada pessoa. */
  async responses(
    viewerId: string,
    groupId: string,
    id: string,
  ): Promise<QuestionnaireResponsesView> {
    await this.requireManager(viewerId, groupId);
    const q = await this.prisma.questionnaire.findFirst({
      where: { id, groupId },
      select: { id: true },
    });
    if (!q) throw new NotFoundException(NOT_FOUND);
    const personSelect = {
      id: true,
      userId: true,
      status: true,
      late: true,
      submittedAt: true,
      remindedAt: true,
      user: { select: { name: true } },
    } as const;
    const [envios, posTreino] = await Promise.all([
      this.prisma.questionnaireDispatch.findMany({
        where: { questionnaireId: id, authorId: viewerId, kind: 'DIRECT' },
        orderBy: { sentAt: 'desc' },
        take: 12,
        select: {
          id: true,
          sentAt: true,
          dueAt: true,
          nextAt: true,
          trigger: true,
          responses: { select: personSelect, orderBy: { createdAt: 'asc' } },
        },
      }),
      this.prisma.questionnaireResponse.findMany({
        where: {
          questionnaireId: id,
          dispatch: { authorId: viewerId, kind: 'POST_WORKOUT' },
        },
        orderBy: { createdAt: 'desc' },
        take: POST_WORKOUT_LIMIT,
        select: { ...personSelect, createdAt: true },
      }),
    ]);
    const userIds = [
      ...new Set([...envios.flatMap((d) => d.responses), ...posTreino].map((r) => r.userId)),
    ];
    const associacoes = await this.prisma.groupMembership.findMany({
      where: { groupId, userId: { in: userIds }, status: MembershipStatus.ACTIVE },
      select: { id: true, userId: true },
    });
    const mid = new Map(associacoes.map((a) => [a.userId, a.id]));
    const row = (r: (typeof posTreino)[number] | (typeof envios)[number]['responses'][number]) => ({
      responseId: r.id,
      membershipId: mid.get(r.userId) ?? null,
      name: r.user.name,
      status: r.status,
      late: r.late,
      submittedAt: r.submittedAt,
      remindedAt: r.remindedAt,
    });
    return {
      questionnaireId: id,
      reminderAfterDays: REMINDER_AFTER_DAYS,
      dispatches: envios.map((d) => ({
        id: d.id,
        sentAt: d.sentAt,
        dueAt: d.dueAt,
        nextAt: d.nextAt,
        trigger: d.trigger,
        stats: statsOf(d.responses),
        people: d.responses.map(row),
      })),
      postWorkout: posTreino.map((r) => ({ ...row(r), sentAt: r.createdAt })),
    };
  }

  /** Uma resposta, com as anteriores da mesma pessoa para comparar (a ficha, #402). */
  async readResponse(
    viewerId: string,
    groupId: string,
    id: string,
    responseId: string,
  ): Promise<ResponseDetailView> {
    await this.requireManager(viewerId, groupId);
    const r = await this.prisma.questionnaireResponse.findFirst({
      where: { id: responseId, questionnaireId: id, groupId },
      select: RESPONSE_GATE_SELECT,
    });
    if (!r) throw new NotFoundException(RESPONSE_NOT_FOUND);
    const membershipId = await this.assertResponseReader(viewerId, r, QUESTIONNAIRE_ACTION.read);
    const anteriores = await this.prisma.questionnaireResponse.findMany({
      where: {
        questionnaireId: id,
        userId: r.userId,
        status: 'SUBMITTED',
        id: { not: r.id },
        submittedAt: { lt: r.submittedAt ?? new Date() },
        dispatch: this.readableDispatchWhere(viewerId),
      },
      orderBy: { submittedAt: 'desc' },
      take: HISTORY_LIMIT,
      select: {
        id: true,
        status: true,
        late: true,
        alert: true,
        answers: true,
        submittedAt: true,
        dispatch: { select: { sentAt: true, dueAt: true, questions: true } },
      },
    });
    const pessoa = await this.prisma.user.findUniqueOrThrow({
      where: { id: r.userId },
      select: { name: true },
    });
    return {
      ...answersView(r),
      questionnaireId: id,
      title: r.questionnaire.title,
      person: { membershipId, name: pessoa.name },
      history: anteriores.map(answersView),
    };
  }

  /**
   * Os questionários respondidos por uma pessoa, na ficha (#402): só o que
   * quem olha pode ler, numa linha de trilha por abertura.
   */
  async memberResponses(
    viewerId: string,
    groupId: string,
    membershipId: string,
  ): Promise<MemberQuestionnairesView> {
    await this.requireManager(viewerId, groupId);
    const m = await this.prisma.groupMembership.findFirst({
      where: { id: membershipId, groupId },
      select: { userId: true },
    });
    if (!m) throw new NotFoundException(MEMBER_NOT_FOUND);
    const rows = await this.prisma.questionnaireResponse.findMany({
      where: { groupId, userId: m.userId, status: 'SUBMITTED' },
      orderBy: { submittedAt: 'desc' },
      take: 50,
      select: RESPONSE_GATE_SELECT,
    });
    const legiveis = rows.filter(
      (r) => r.dispatch.authorId === viewerId || !r.dispatch.visibleToAuthorOnly,
    );
    // Uma conferência (e uma linha na trilha) por regra: o que quem olha pediu
    // e o que a equipe que acompanha pode ler. Quem não passa numa delas não
    // vê nada daquela regra.
    const minhas = legiveis.filter((r) => r.dispatch.authorId === viewerId);
    const daEquipe = legiveis.filter((r) => r.dispatch.authorId !== viewerId);
    const passa = async (lista: GatedResponse[]) => {
      if (lista.length === 0) return [];
      try {
        await this.assertResponseReader(viewerId, lista[0]!, QUESTIONNAIRE_ACTION.member);
        return lista;
      } catch (err) {
        if (err instanceof NotFoundException) return [];
        throw err;
      }
    };
    const lidas = [...(await passa(minhas)), ...(await passa(daEquipe))].sort(
      (a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0),
    );
    return {
      items: lidas.map((r) => ({
        ...answersView(r),
        questionnaireId: r.questionnaireId,
        title: r.questionnaire.title,
      })),
    };
  }

  /**
   * As respostas que entram em "Para revisar" (#399) para quem pediu: as
   * enviadas nos últimos dias, com o "Atenção" do sim/não de alerta. Cada uma
   * passa pela porta de leitura (e pela trilha), como o resto da fila.
   */
  async reviewItems(
    viewerId: string,
    groupId: string,
    since: Date,
    now: Date,
  ): Promise<
    { refId: string; userId: string; at: Date; title: string; alert: boolean; late: boolean }[]
  > {
    const rows = await this.prisma.questionnaireResponse.findMany({
      where: {
        groupId,
        status: 'SUBMITTED',
        submittedAt: { gte: since, lte: now },
        dispatch: { authorId: viewerId },
      },
      select: RESPONSE_GATE_SELECT,
    });
    const out = [];
    for (const r of rows) {
      try {
        await this.assertResponseReader(viewerId, r, QUESTIONNAIRE_ACTION.queue);
      } catch (err) {
        if (err instanceof NotFoundException) continue;
        throw err;
      }
      out.push({
        refId: r.id,
        userId: r.userId,
        at: r.submittedAt!,
        title: r.questionnaire.title,
        alert: r.alert,
        late: r.late,
      });
    }
    return out;
  }

  /** O dono da resposta, para o "Visto" da fila; nulo se quem olha não pode lê-la. */
  async reviewSubject(
    viewerId: string,
    groupId: string,
    responseId: string,
  ): Promise<string | null> {
    const r = await this.prisma.questionnaireResponse.findFirst({
      where: { id: responseId, groupId, status: 'SUBMITTED' },
      select: RESPONSE_GATE_SELECT,
    });
    if (!r) return null;
    try {
      await this.assertResponseReader(viewerId, r, QUESTIONNAIRE_ACTION.queue);
      return r.userId;
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
  }

  // ------------------------------------------------------------ jobs

  /**
   * A recorrência (semanal ou mensal): o envio vencido em `nextAt` gera o
   * seguinte para as mesmas pessoas, com as perguntas de hoje. Quem saiu ou
   * revogou o vínculo fica de fora (`dispatchTo`); sem ninguém, para.
   */
  async runRecurrence(now: Date): Promise<number> {
    const vencidos = await this.prisma.questionnaireDispatch.findMany({
      where: { nextAt: { lte: now }, kind: 'DIRECT', authorId: { not: null } },
      take: 100,
      select: {
        id: true,
        authorId: true,
        questionnaireId: true,
        nextAt: true,
        sentAt: true,
        anchorAt: true,
        questionnaire: { select: { recurrence: true } },
        responses: { select: { userId: true } },
      },
    });
    let criados = 0;
    for (const d of vencidos) {
      // Fecha este antes de criar o próximo: dois jobs juntos não mandam dois.
      const claimed = await this.prisma.questionnaireDispatch.updateMany({
        where: { id: d.id, nextAt: { lte: now } },
        data: { nextAt: null },
      });
      if (claimed.count === 0) continue;
      if (d.questionnaire.recurrence === ('NONE' satisfies QuestionnaireRecurrence)) continue;
      try {
        // O envio sai na hora marcada (`nextAt`), não na do job, e a série
        // segue a âncora do primeiro envio.
        const r = await this.dispatchTo(
          d.questionnaireId,
          d.responses.map((x) => ({ userId: x.userId })),
          {
            authorId: d.authorId!,
            trigger: 'recurrence',
            now: d.nextAt!,
            anchorAt: d.anchorAt ?? d.sentAt,
          },
        );
        if (r.sent > 0) criados += 1;
      } catch (err) {
        // Quem pediu saiu da equipe: a recorrência para, sem erro.
        if (err instanceof ForbiddenException || err instanceof NotFoundException) continue;
        // Erro inesperado: devolve o próximo envio, para a série não sumir.
        await this.prisma.questionnaireDispatch.updateMany({
          where: { id: d.id, nextAt: null },
          data: { nextAt: d.nextAt },
        });
        this.logger.error(
          `Recorrência do envio ${d.id} falhou: ${err instanceof Error ? err.message : String(err)}`,
        );
        throw err;
      }
    }
    return criados;
  }

  /**
   * O lembrete de 2 dias sem resposta (Pn-29b): um aviso por pessoa, juntando
   * todos os pedidos dela que passaram dos 2 dias (o push agrupado). Sai uma
   * vez por resposta.
   */
  async sendReminders(now: Date): Promise<number> {
    const limite = new Date(now.getTime() - REMINDER_AFTER_DAYS * DIA_MS);
    const rows = await this.prisma.questionnaireResponse.findMany({
      where: {
        status: { in: ['PENDING', 'DRAFT'] },
        remindedAt: null,
        dispatch: { kind: 'DIRECT', sentAt: { lte: limite }, authorId: { not: null } },
      },
      take: 500,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        userId: true,
        groupId: true,
        dispatch: { select: { title: true, authorId: true, author: { select: { name: true } } } },
      },
    });
    const porPessoa = new Map<string, typeof rows>();
    for (const r of rows) {
      // Sem vínculo com quem pediu, a resposta não seria lida: não insiste.
      const link = await this.prisma.professionalLink.findFirst({
        where: {
          subjectUserId: r.userId,
          professionalId: r.dispatch.authorId!,
          groupId: r.groupId,
          revokedAt: null,
        },
        select: { id: true },
      });
      if (!link) continue;
      porPessoa.set(r.userId, [...(porPessoa.get(r.userId) ?? []), r]);
    }
    let avisos = 0;
    for (const [userId, lista] of porPessoa) {
      const claimed = await this.prisma.questionnaireResponse.updateMany({
        where: { id: { in: lista.map((r) => r.id) }, remindedAt: null },
        data: { remindedAt: now },
      });
      if (claimed.count === 0) continue;
      const primeiro = lista[0]!;
      const quem = firstName(primeiro.dispatch.author?.name ?? 'A equipe');
      this.notifications.notify(
        [userId],
        lista.length === 1
          ? {
              kind: NotificationKind.QUESTIONNAIRE,
              title: `Falta responder: ${primeiro.dispatch.title}`,
              body: `${quem} está esperando. Seu rascunho fica salvo.`,
              url: `/questionnaires/${primeiro.id}`,
            }
          : {
              kind: NotificationKind.QUESTIONNAIRE,
              title: `${lista.length} questionários para responder`,
              body: 'Toque para ver. Seus rascunhos ficam salvos.',
              url: `/questionnaires/${primeiro.id}`,
            },
      );
      avisos += 1;
    }
    return avisos;
  }

  // ------------------------------------------------------------ portas

  /**
   * A porta de leitura da resposta. Lê quem pediu (ou, com o questionário
   * aberto à equipe, quem tem vínculo e acompanha a pessoa), com os dois ativos
   * na comunidade, quem lê num papel que recebe vínculo e o vínculo vivo:
   * revogar o compartilhamento ou sair da comunidade corta a leitura. Grava a
   * linha da trilha antes de responder, também na negativa. Devolve o id da
   * associação da pessoa.
   */
  private async assertResponseReader(
    viewerId: string,
    r: GatedResponse,
    action: string,
  ): Promise<string> {
    const [pessoa, leitor] = await Promise.all([
      this.prisma.groupMembership.findUnique({
        where: { groupId_userId: { groupId: r.groupId, userId: r.userId } },
        select: {
          id: true,
          status: true,
          accompaniedById: true,
          group: { select: { proSeeOnlyAssigned: true } },
        },
      }),
      this.prisma.groupMembership.findUnique({
        where: { groupId_userId: { groupId: r.groupId, userId: viewerId } },
        select: { id: true, role: true, status: true },
      }),
    ]);
    const pediu = r.dispatch.authorId === viewerId;
    const pode =
      (pediu || !r.dispatch.visibleToAuthorOnly) &&
      pessoa?.status === MembershipStatus.ACTIVE &&
      leitor?.status === MembershipStatus.ACTIVE &&
      canReceiveLink(leitor.role) &&
      (pediu ||
        !seesOnlyAccompanied(leitor.role, pessoa.group.proSeeOnlyAssigned) ||
        pessoa.accompaniedById === leitor.id);
    const link = pode
      ? await this.prisma.professionalLink.findFirst({
          where: {
            professionalId: viewerId,
            subjectUserId: r.userId,
            groupId: r.groupId,
            revokedAt: null,
          },
          select: { id: true },
        })
      : null;
    await this.audit.record({
      linkId: link?.id ?? null,
      professionalId: viewerId,
      subjectUserId: r.userId,
      scope: null,
      groupId: r.groupId,
      action,
      denied: link === null,
    });
    if (!link || !pessoa) throw new NotFoundException(RESPONSE_NOT_FOUND);
    return pessoa.id;
  }

  /** As respostas antigas que quem olha também pode ler: as que pediu, ou as de envio aberto à equipe. */
  private readableDispatchWhere(viewerId: string): Prisma.QuestionnaireDispatchWhereInput {
    return { OR: [{ authorId: viewerId }, { visibleToAuthorOnly: false }] };
  }

  private requireManager(viewerId: string, groupId: string): Promise<GroupRole> {
    return requireContentRole(this.prisma, viewerId, groupId, 'questionnaire.manage', FORBIDDEN);
  }

  /** Confere que quem olha edita; devolve o autor do questionário. */
  private async requireEditable(
    viewerId: string,
    groupId: string,
    id: string,
  ): Promise<string | null> {
    const role = await this.requireManager(viewerId, groupId);
    const q = await this.prisma.questionnaire.findFirst({
      where: { id, groupId },
      select: { authorId: true },
    });
    if (!q) throw new NotFoundException(NOT_FOUND);
    if (q.authorId !== viewerId && role !== GroupRole.OWNER) {
      throw new ForbiddenException('Só quem montou, ou o dono, muda este questionário');
    }
    return q.authorId;
  }

  private assertDueDays(n: number): void {
    if (
      !Number.isInteger(n) ||
      n < QUESTIONNAIRE_LIMITS.dueDaysMin ||
      n > QUESTIONNAIRE_LIMITS.dueDaysMax
    ) {
      throw new BadRequestException('O prazo vai de 1 a 30 dias.');
    }
  }

  /** Os campos do questionário conferidos; o plano ligado tem de ser de treino desta comunidade. */
  private async fields(groupId: string, input: QuestionnaireInput): Promise<QuestionnaireInput> {
    const out: QuestionnaireInput = {};
    if (input.title !== undefined) {
      const t = input.title.trim();
      if (!t) throw new BadRequestException('Dê um nome ao questionário.');
      if (t.length > QUESTIONNAIRE_LIMITS.title) {
        throw new BadRequestException(`O nome vai até ${QUESTIONNAIRE_LIMITS.title} caracteres.`);
      }
      out.title = t;
    }
    if (input.intro !== undefined) {
      const t = input.intro?.trim() ?? '';
      if (t.length > QUESTIONNAIRE_LIMITS.intro) {
        throw new BadRequestException(
          `A abertura vai até ${QUESTIONNAIRE_LIMITS.intro} caracteres.`,
        );
      }
      out.intro = t || null;
    }
    if (input.recurrence !== undefined) out.recurrence = input.recurrence;
    if (input.visibleToAuthorOnly !== undefined)
      out.visibleToAuthorOnly = input.visibleToAuthorOnly;
    if (input.dueDays !== undefined) {
      this.assertDueDays(input.dueDays);
      out.dueDays = input.dueDays;
    }
    if (input.linkedPlanId !== undefined) {
      if (input.linkedPlanId !== null) {
        const plano = await this.prisma.groupPlanTemplate.findFirst({
          where: { id: input.linkedPlanId, groupId, kind: PlanTemplateKind.WORKOUT },
          select: { id: true },
        });
        if (!plano) throw new NotFoundException('Plan not found');
      }
      out.linkedPlanId = input.linkedPlanId;
    }
    return out;
  }

  /** Quem pode receber de quem envia: membro ativo, com vínculo ativo, no recorte do #404. */
  private async linkedMembers(viewerId: string, groupId: string) {
    const [links, meus] = await Promise.all([
      this.prisma.professionalLink.findMany({
        where: { professionalId: viewerId, groupId, revokedAt: null },
        select: { subjectUserId: true },
      }),
      accompaniedOnly(this.prisma, viewerId, groupId),
    ]);
    return this.prisma.groupMembership.findMany({
      where: {
        groupId,
        status: MembershipStatus.ACTIVE,
        role: GroupRole.MEMBER,
        userId: { in: links.map((l) => l.subjectUserId) },
        ...(meus ? { id: { in: [...meus] } } : {}),
      },
      select: { id: true, userId: true, user: { select: { name: true } } },
    });
  }

  /** Para o envio: quem pode receber este questionário de quem olha (Pn-18 e Pn-29). */
  async recipients(
    viewerId: string,
    groupId: string,
  ): Promise<{ recipients: { membershipId: string; name: string; accompaniedByMe: boolean }[] }> {
    await this.requireManager(viewerId, groupId);
    const [pessoas, eu] = await Promise.all([
      this.linkedMembers(viewerId, groupId),
      this.prisma.groupMembership.findUnique({
        where: { groupId_userId: { groupId, userId: viewerId } },
        select: { id: true },
      }),
    ]);
    const acompanhados = new Set(
      (
        await this.prisma.groupMembership.findMany({
          where: { groupId, accompaniedById: eu?.id ?? '-' },
          select: { id: true },
        })
      ).map((m) => m.id),
    );
    return {
      recipients: pessoas
        .map((p) => ({
          membershipId: p.id,
          name: p.user.name,
          accompaniedByMe: acompanhados.has(p.id),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    };
  }
}
