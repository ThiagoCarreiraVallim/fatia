import {
  BadRequestException,
  ConflictException,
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
  Prisma,
  ShareScope,
  type AssessmentPerformer,
  type AssessmentSection,
} from '@fatia/db';
import {
  AssessmentService,
  customOf,
  requestStatus,
  type AssessmentView,
  type RequestStatusView,
} from '../assessments/assessment.service';
import { energyEstimate } from '../assessments/assessment-math';
import {
  recordedByTeamNotice,
  requestTitle,
  requestedNotice,
} from '../assessments/assessment-notices';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { ageOn } from '../nutrition/goal-suggestion';
import { addDaysIso, dateInTz, todayInTz } from '../progress/helpers/date-tz';
import { isCalendarDay } from '../progress/helpers/log-day';
import { ProgressService } from '../progress/progress.service';
import { requireContentRole } from './content-roles';
import type {
  CreateAssessmentRequestDto,
  TeamRecordAssessmentDto,
} from './dto/assessment-team.dto';
import { MEMBER_NOT_FOUND } from './member-file-target';
import { ProfessionalAccessService } from './professional-access.service';
import { accompaniedOnly } from './team-reach';

/** O pedido seguinte da repetição abre esta quantidade de dias antes do prazo. */
export const REPEAT_LEAD_DAYS = 7;
/** "Lembrar" vale uma vez por dia por pedido. */
const REMIND_EVERY_MS = 24 * 60 * 60_000;
/** O job da repetição roda de hora em hora. */
const REPEAT_EVERY_MS = 60 * 60_000;
/** O prazo vai até um ano à frente. */
const MAX_DUE_DAYS = 365;
/** Linhas da tabela de avaliações do painel. */
const LIST_LIMIT = 200;
/** "Feitas" do contador: os últimos 30 dias. */
const DONE_WINDOW_DAYS = 30;
/** Janela do peso e da variação da aba Corpo (a mesma do resumo da ficha). */
const BODY_DAYS = 60;

const FORBIDDEN = 'Seu papel não pede nem registra avaliação física';

/** Os nomes das operações na trilha da pessoa ("Quem olhou seus dados"). */
export const ASSESSMENT_ACTIONS = {
  list: 'list_assessments',
  compare: 'compare_assessments',
  pdf: 'assessment_pdf_link',
  record: 'record_assessment',
} as const;

export interface TeamRequestView {
  id: string;
  title: string;
  membershipId: string | null;
  memberName: string;
  requestedByName: string | null;
  /** Quem olha é quem pediu: pode cancelar (o dono também). */
  isMine: boolean;
  canCancel: boolean;
  sections: AssessmentSection[];
  customMetrics: Array<{ id: string; name: string; unit: string }>;
  dueOn: string;
  repeatEveryDays: number | null;
  performer: AssessmentPerformer;
  status: RequestStatusView;
  doneAt: Date | null;
  /** Feita pela própria pessoa ("por ela") ou registrada com a equipe. */
  doneBy: 'self' | 'team' | null;
  remindedAt: Date | null;
  createdAt: Date;
}

export interface TeamRequestList {
  counts: { pending: number; overdue: number; doneLast30: number; repeating: number };
  requests: TeamRequestView[];
}

export interface StudentAssessments {
  assessments: AssessmentView[];
  toConfirm: AssessmentView[];
  /** As pesagens dos últimos 60 dias, para o gráfico de Pn-05b. */
  weight: {
    currentKg: number | null;
    deltaKg: number;
    sinceDays: number;
    points: Array<{ date: string; weightKg: number }>;
  };
  /** TMB (Mifflin-St Jeor) e gasto do dia; nulo sem sexo, idade, altura ou peso. */
  energy: { bmrKcal: number; dailyKcal: number | null } | null;
}

const TEAM_REQUEST_INCLUDE = {
  user: { select: { name: true, timezone: true } },
  requestedBy: { select: { name: true } },
  customMetrics: { select: { id: true, name: true, unit: true }, orderBy: { position: 'asc' } },
  // Só quem registrou ("feita por ela" ou com a equipe), nunca uma medida.
  assessment: { select: { authorId: true } },
} satisfies Prisma.AssessmentRequestInclude;

/**
 * A avaliação física do lado da equipe (#383, Pn-17, Pn-17c, Pn-05b e Pn-05c).
 *
 * Duas camadas, como na ficha:
 *
 * - O **pedido** (para quem, o que medir, prazo, repetição, quem faz, status)
 *   é da equipe: sai com `member.assessments` no papel e a pessoa amarrada à
 *   comunidade da URL, sem medida nenhuma.
 * - O **resultado** é dado de Corpo da pessoa: só pela porta de leitura, com
 *   Corpo liberado para quem olha, e cada leitura (inclusive a negada) entra na
 *   trilha dela. Registrar junto também passa pela porta e nasce "a confirmar":
 *   nada entra no histórico da pessoa sem o aceite dela no app.
 */
@Injectable()
export class AssessmentTeamService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssessmentTeamService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProfessionalAccessService,
    private readonly assessments: AssessmentService,
    private readonly notifications: NotificationService,
    private readonly progress: ProgressService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.runRepeats(new Date()).catch((err: unknown) =>
        this.logger.warn(
          `Repetição de avaliação falhou: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }, REPEAT_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // ------------------------------------------------------------- pedidos

  /**
   * "Pedir avaliação": uma linha por pessoa, numa transação só. Cada pessoa
   * precisa ser membro ativo desta comunidade, dentro do "profissionais veem
   * só quem acompanham", e ter vínculo ativo com quem pede (como mandar
   * plano). Um id que falhe barra o pedido inteiro, como inexistente.
   */
  async createRequests(
    viewerId: string,
    groupId: string,
    dto: CreateAssessmentRequestDto,
  ): Promise<TeamRequestView[]> {
    await requireContentRole(this.prisma, viewerId, groupId, 'member.assessments', FORBIDDEN);
    const metrics = (dto.customMetrics ?? []).map((m) => ({
      name: m.name.trim(),
      unit: m.unit.trim(),
    }));
    if (metrics.some((m) => !m.name || !m.unit)) {
      throw new BadRequestException('A métrica própria precisa de nome e unidade.');
    }
    if (dto.sections.length === 0 && metrics.length === 0) {
      throw new BadRequestException('Escolha ao menos uma seção ou métrica para medir.');
    }
    if (!isCalendarDay(dto.dueOn)) throw new BadRequestException('O prazo não é uma data válida.');

    const rows = await this.prisma.groupMembership.findMany({
      where: { id: { in: dto.membershipIds } },
      select: {
        id: true,
        groupId: true,
        userId: true,
        role: true,
        status: true,
        user: { select: { name: true, timezone: true } },
      },
    });
    const meus = await accompaniedOnly(this.prisma, viewerId, groupId);
    const ok = rows.filter(
      (m) =>
        m.groupId === groupId &&
        m.status === MembershipStatus.ACTIVE &&
        m.role === GroupRole.MEMBER &&
        (!meus || meus.has(m.id)),
    );
    if (ok.length !== dto.membershipIds.length) throw new NotFoundException(MEMBER_NOT_FOUND);
    const links = await this.prisma.professionalLink.findMany({
      where: {
        professionalId: viewerId,
        groupId,
        revokedAt: null,
        subjectUserId: { in: ok.map((m) => m.userId) },
      },
      select: { subjectUserId: true },
    });
    const linked = new Set(links.map((l) => l.subjectUserId));
    if (ok.some((m) => !linked.has(m.userId))) throw new NotFoundException(MEMBER_NOT_FOUND);

    for (const m of ok) {
      const today = todayInTz(m.user.timezone);
      if (dto.dueOn < today) throw new BadRequestException('O prazo já passou.');
      if (dto.dueOn > addDaysIso(today, MAX_DUE_DAYS)) {
        throw new BadRequestException('O prazo vai até um ano à frente.');
      }
    }
    const open = await this.prisma.assessmentRequest.findFirst({
      where: { groupId, status: 'PENDING', userId: { in: ok.map((m) => m.userId) } },
      select: { user: { select: { name: true } } },
    });
    if (open) {
      throw new ConflictException(
        `${open.user.name.split(' ')[0]} já tem uma avaliação pedida em aberto nesta comunidade.`,
      );
    }

    const requester = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { name: true },
    });
    // O índice único parcial (um pedido aberto por pessoa e comunidade) segura
    // dois "Pedir" juntos: o segundo cai aqui como 409, e a transação desfaz tudo.
    const created = await this.prisma
      .$transaction((tx) =>
        Promise.all(
          ok.map((m) =>
            tx.assessmentRequest.create({
              data: {
                groupId,
                userId: m.userId,
                requestedById: viewerId,
                sections: dto.sections,
                dueOn: dto.dueOn,
                repeatEveryDays: dto.repeatEveryDays ?? null,
                performer: dto.performer,
                customMetrics: { create: metrics.map((c, position) => ({ ...c, position })) },
              },
              include: TEAM_REQUEST_INCLUDE,
            }),
          ),
        ),
      )
      .catch((err: unknown) => {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictException('Já há uma avaliação pedida em aberto para essa pessoa.');
        }
        throw err;
      });
    for (const r of created) {
      this.notifications.notify(
        [r.userId],
        requestedNotice({ requestId: r.id, requesterName: requester.name, dueOn: r.dueOn }),
      );
    }
    const byUser = new Map(ok.map((m) => [m.userId, m.id]));
    return created.map((r) =>
      this.requestView(r, viewerId, GroupRole.PROFESSIONAL, byUser.get(r.userId) ?? null),
    );
  }

  /**
   * A tabela de Pn-17 e o estado do pedido na ficha (Pn-05c): sempre visível
   * para quem tem `member.assessments`, sem medida nenhuma. Com `membershipId`,
   * só a daquela pessoa.
   */
  async listRequests(
    viewerId: string,
    groupId: string,
    membershipId?: string,
  ): Promise<TeamRequestList> {
    const role = await requireContentRole(
      this.prisma,
      viewerId,
      groupId,
      'member.assessments',
      FORBIDDEN,
    );
    const meus = await accompaniedOnly(this.prisma, viewerId, groupId);
    let onlyUser: string | undefined;
    if (membershipId) {
      const m = await this.prisma.groupMembership.findUnique({
        where: { id: membershipId },
        select: { groupId: true, userId: true },
      });
      if (!m || m.groupId !== groupId || (meus && !meus.has(membershipId))) {
        throw new NotFoundException(MEMBER_NOT_FOUND);
      }
      onlyUser = m.userId;
    }
    const rows = await this.prisma.assessmentRequest.findMany({
      where: { groupId, ...(onlyUser && { userId: onlyUser }) },
      include: TEAM_REQUEST_INCLUDE,
      orderBy: [{ dueOn: 'desc' }, { createdAt: 'desc' }],
      take: LIST_LIMIT,
    });
    // Só quem ainda está na comunidade: o pedido de quem saiu foi cancelado na saída.
    const memberships = await this.prisma.groupMembership.findMany({
      where: {
        groupId,
        status: MembershipStatus.ACTIVE,
        userId: { in: [...new Set(rows.map((r) => r.userId))] },
      },
      select: { id: true, userId: true },
    });
    const membershipOf = new Map(memberships.map((m) => [m.userId, m.id]));
    const visible = rows.filter((r) => {
      const id = membershipOf.get(r.userId);
      return id !== undefined && (!meus || meus.has(id));
    });
    const views = visible.map((r) =>
      this.requestView(r, viewerId, role, membershipOf.get(r.userId) ?? null),
    );
    const since = new Date(Date.now() - DONE_WINDOW_DAYS * 86_400_000);
    const order: Record<RequestStatusView, number> = {
      OVERDUE: 0,
      PENDING: 1,
      DONE: 2,
      CANCELLED: 3,
    };
    views.sort(
      (a, b) =>
        order[a.status] - order[b.status] ||
        (a.status === 'DONE'
          ? (b.doneAt?.getTime() ?? 0) - (a.doneAt?.getTime() ?? 0)
          : a.dueOn.localeCompare(b.dueOn)),
    );
    return {
      counts: {
        pending: views.filter((v) => v.status === 'PENDING').length,
        overdue: views.filter((v) => v.status === 'OVERDUE').length,
        doneLast30: views.filter((v) => v.status === 'DONE' && v.doneAt && v.doneAt >= since)
          .length,
        // "Repetem sozinhas": os pedidos vivos com repetição (o feito gera o seguinte).
        repeating: views.filter(
          (v) => v.repeatEveryDays !== null && (v.status === 'PENDING' || v.status === 'OVERDUE'),
        ).length,
      },
      requests: views,
    };
  }

  /**
   * "Lembrar" (Pn-17): manda o aviso do pedido de novo, no máximo uma vez por
   * dia por pedido. Quem pode pedir pode lembrar; o pedido precisa estar aberto.
   */
  async remind(viewerId: string, groupId: string, id: string): Promise<{ ok: true }> {
    await requireContentRole(this.prisma, viewerId, groupId, 'member.assessments', FORBIDDEN);
    const r = await this.prisma.assessmentRequest.findUnique({
      where: { id },
      select: {
        groupId: true,
        userId: true,
        status: true,
        dueOn: true,
        remindedAt: true,
        requestedBy: { select: { name: true } },
      },
    });
    if (!r || r.groupId !== groupId || !(await this.reaches(viewerId, groupId, r.userId))) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    if (r.status !== 'PENDING') throw new ConflictException('Este pedido não está mais em aberto.');
    const now = new Date();
    if (r.remindedAt && now.getTime() - r.remindedAt.getTime() < REMIND_EVERY_MS) {
      throw new ConflictException('Já foi lembrado hoje. Tente amanhã.');
    }
    // Trava a vaga antes do aviso: dois toques juntos mandam um só.
    const claimed = await this.prisma.assessmentRequest.updateMany({
      where: {
        id,
        OR: [
          { remindedAt: null },
          { remindedAt: { lt: new Date(now.getTime() - REMIND_EVERY_MS) } },
        ],
      },
      data: { remindedAt: now },
    });
    if (claimed.count === 0) throw new ConflictException('Já foi lembrado hoje. Tente amanhã.');
    this.notifications.notify(
      [r.userId],
      requestedNotice({
        requestId: id,
        requesterName: r.requestedBy?.name ?? null,
        dueOn: r.dueOn,
      }),
    );
    return { ok: true };
  }

  /**
   * Quem olha alcança a pessoa: membro ativo desta comunidade e, com
   * "profissionais veem só quem acompanham", acompanhado por quem olha. A
   * mesma regra da listagem.
   */
  private async reaches(viewerId: string, groupId: string, userId: string): Promise<boolean> {
    const m = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { id: true, status: true },
    });
    if (!m || m.status !== MembershipStatus.ACTIVE) return false;
    const meus = await accompaniedOnly(this.prisma, viewerId, groupId);
    return !meus || meus.has(m.id);
  }

  /** Cancelar um pedido em aberto: quem pediu ou o dono. Para a repetição junto. */
  async cancelRequest(viewerId: string, groupId: string, id: string): Promise<{ ok: true }> {
    const role = await requireContentRole(
      this.prisma,
      viewerId,
      groupId,
      'member.assessments',
      FORBIDDEN,
    );
    const r = await this.prisma.assessmentRequest.findUnique({
      where: { id },
      select: { groupId: true, requestedById: true, status: true },
    });
    if (!r || r.groupId !== groupId) throw new NotFoundException('Pedido não encontrado.');
    if (r.requestedById !== viewerId && role !== GroupRole.OWNER) {
      throw new ForbiddenException('Só quem pediu, ou o dono, cancela o pedido.');
    }
    if (r.status !== 'PENDING') throw new ConflictException('Este pedido não está mais em aberto.');
    await this.prisma.assessmentRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
    return { ok: true };
  }

  /**
   * A repetição: para cada pedido feito com "a cada N dias" e sem o seguinte,
   * cria o próximo `REPEAT_LEAD_DAYS` antes do prazo (feito + N) e avisa a
   * pessoa. Só enquanto ela continua na comunidade. `previousId` é único:
   * dois disparos juntos criam um só.
   */
  async runRepeats(now: Date): Promise<number> {
    const done = await this.prisma.assessmentRequest.findMany({
      // Só os que ainda podem gerar o próximo: a pessoa ativa na comunidade e quem
      // pediu ainda com vínculo com ela. Os parados não ocupam o lote.
      where: {
        status: 'DONE',
        repeatEveryDays: { not: null },
        doneAt: { not: null },
        next: null,
        requestedById: { not: null },
      },
      orderBy: { doneAt: 'asc' },
      include: {
        customMetrics: { orderBy: { position: 'asc' } },
        user: { select: { timezone: true } },
        requestedBy: { select: { name: true } },
        group: { select: { memberships: { select: { userId: true, status: true } } } },
      },
      take: 500,
    });
    let created = 0;
    for (const r of done) {
      const tz = r.user.timezone;
      const dueOn = addDaysIso(dateInTz(r.doneAt!, tz), r.repeatEveryDays!);
      if (dateInTz(now, tz) < addDaysIso(dueOn, -REPEAT_LEAD_DAYS)) continue;
      const still = r.group.memberships.find((m) => m.userId === r.userId);
      if (still?.status !== MembershipStatus.ACTIVE) continue;
      const asker = r.group.memberships.find((m) => m.userId === r.requestedById);
      if (asker?.status !== MembershipStatus.ACTIVE) continue;
      const linked = await this.prisma.professionalLink.count({
        where: {
          professionalId: r.requestedById!,
          subjectUserId: r.userId,
          groupId: r.groupId,
          revokedAt: null,
        },
      });
      if (linked === 0) continue;
      try {
        const next = await this.prisma.assessmentRequest.create({
          data: {
            groupId: r.groupId,
            userId: r.userId,
            requestedById: r.requestedById,
            sections: r.sections,
            dueOn,
            repeatEveryDays: r.repeatEveryDays,
            performer: r.performer,
            previousId: r.id,
            customMetrics: {
              create: r.customMetrics.map((c) => ({
                name: c.name,
                unit: c.unit,
                position: c.position,
              })),
            },
          },
          select: { id: true },
        });
        created += 1;
        this.notifications.notify(
          [r.userId],
          requestedNotice({
            requestId: next.id,
            requesterName: r.requestedBy?.name ?? null,
            dueOn,
          }),
        );
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
        throw err;
      }
    }
    return created;
  }

  // ------------------------------------------------------------- resultado (Corpo)

  /** A aba Corpo da ficha com Corpo liberado (Pn-05b). Sem ele, 404 e a negada na trilha. */
  async studentAssessments(viewerId: string, membershipId: string): Promise<StudentAssessments> {
    const userId = await this.access.assertReadable(
      viewerId,
      membershipId,
      ShareScope.BODY,
      ASSESSMENT_ACTIONS.list,
    );
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        timezone: true,
        sex: true,
        birthDate: true,
        heightCm: true,
        activityLevel: true,
      },
    });
    const [list, w] = await Promise.all([
      this.assessments.list(userId, viewerId),
      this.progress.weightProgress(BODY_DAYS, { userId, timezone: user.timezone }),
    ]);
    const today = todayInTz(user.timezone);
    const height =
      list.assessments.find((a) => a.values.heightCm !== null)?.values.heightCm ?? user.heightCm;
    return {
      ...list,
      weight: {
        currentKg: w.currentWeightKg,
        deltaKg: Math.round(w.totalDeltaKg * 10) / 10,
        sinceDays: BODY_DAYS,
        points: w.points,
      },
      energy: energyEstimate({
        weightKg: w.latest?.weightKg ?? null,
        heightCm: height ?? null,
        sex: user.sex,
        age: user.birthDate ? ageOn(user.birthDate.toISOString().slice(0, 10), today) : null,
        activityLevel: user.activityLevel,
      }),
    };
  }

  async compareForStudent(viewerId: string, membershipId: string, a: string, b: string) {
    const userId = await this.access.assertReadable(
      viewerId,
      membershipId,
      ShareScope.BODY,
      ASSESSMENT_ACTIONS.compare,
    );
    return this.assessments.compare(userId, a, b);
  }

  /** "PDF para a Ana": o link curto, que confere a porta de novo na baixa. */
  async pdfForStudent(viewerId: string, membershipId: string, a: string, b: string) {
    const userId = await this.access.assertReadable(
      viewerId,
      membershipId,
      ShareScope.BODY,
      ASSESSMENT_ACTIONS.pdf,
    );
    return this.assessments.pdfLink(userId, a, b, { professionalId: viewerId, membershipId });
  }

  /**
   * "Registrar avaliação" junto com a pessoa. Exige Corpo liberado; nasce a
   * confirmar, e só entra no histórico (e no peso) quando ela aceita no app.
   */
  async recordForStudent(
    viewerId: string,
    membershipId: string,
    dto: TeamRecordAssessmentDto,
  ): Promise<AssessmentView> {
    const userId = await this.access.assertReadable(
      viewerId,
      membershipId,
      ShareScope.BODY,
      ASSESSMENT_ACTIONS.record,
    );
    const [membership, user] = await Promise.all([
      this.prisma.groupMembership.findUniqueOrThrow({
        where: { id: membershipId },
        select: { groupId: true },
      }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
    ]);
    let custom: ReturnType<typeof customOf> = [];
    if (dto.requestId) {
      const r = await this.prisma.assessmentRequest.findUnique({
        where: { id: dto.requestId },
        include: { customMetrics: true, assessment: { select: { id: true } } },
      });
      if (!r || r.userId !== userId || r.groupId !== membership.groupId) {
        throw new NotFoundException('Pedido não encontrado.');
      }
      if (r.status !== 'PENDING' || r.assessment) {
        throw new ConflictException('Este pedido já foi respondido.');
      }
      custom = customOf(dto, r.customMetrics);
    } else if (dto.custom?.length) {
      throw new BadRequestException('Métrica própria só vale dentro de um pedido.');
    }
    const id = await this.assessments.write(userId, user.timezone, dto, {
      authorId: viewerId,
      confirmed: false,
      requestId: dto.requestId ?? null,
      custom,
    });
    const author = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { name: true },
    });
    this.notifications.notify(
      [userId],
      recordedByTeamNotice({ assessmentId: id, authorName: author.name }),
    );
    return this.assessments.get(userId, id, viewerId);
  }

  // ------------------------------------------------------------- internos

  private requestView(
    r: Prisma.AssessmentRequestGetPayload<{ include: typeof TEAM_REQUEST_INCLUDE }>,
    viewerId: string,
    role: GroupRole,
    membershipId: string | null,
  ): TeamRequestView {
    const status = requestStatus(r, todayInTz(r.user.timezone));
    const isMine = r.requestedById === viewerId;
    return {
      id: r.id,
      title: requestTitle(r.dueOn),
      membershipId,
      memberName: r.user.name,
      requestedByName: r.requestedBy?.name ?? null,
      isMine,
      canCancel:
        (status === 'PENDING' || status === 'OVERDUE') && (isMine || role === GroupRole.OWNER),
      sections: r.sections,
      customMetrics: r.customMetrics,
      dueOn: r.dueOn,
      repeatEveryDays: r.repeatEveryDays,
      performer: r.performer,
      status,
      doneAt: r.doneAt,
      doneBy: r.assessment ? (r.assessment.authorId === r.userId ? 'self' : 'team') : null,
      remindedAt: r.remindedAt,
      createdAt: r.createdAt,
    };
  }
}
