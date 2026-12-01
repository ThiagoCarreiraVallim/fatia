import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  AutomationAction,
  AutomationTrigger,
  GroupRole,
  MembershipStatus,
  Prisma,
  type Automation,
} from '@fatia/db';
import { ProgramService } from '../billing/program.service';
import { PrismaService } from '../common/prisma.service';
import {
  eventKeyOf,
  MAX_AUTOMATION_NAME,
  parseActionParams,
  parseTriggerParams,
} from './automation-rules';
import { can, assertGroupAction } from './permissions';
import { PlanSendService } from './plan-send.service';
import { QuestionnaireService } from './questionnaire.service';

const NOT_FOUND = 'Automação não encontrada';
const FORBIDDEN = 'Seu papel nesta comunidade não cria automações';
/** De quanto em quanto tempo o motor olha os eventos. */
const SWEEP_EVERY_MS = 60_000;
/** Evento mais velho que isto não dispara (instância parada por dias não despeja tudo). */
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
/** Execução em andamento há mais que isto: a instância caiu no meio. */
const STALE_MS = 10 * 60 * 1000;
const INTERRUPTED =
  'A execução parou no meio e não foi repetida, para não mandar duas vezes. Confira a pessoa.';

export interface AutomationInput {
  name?: string | null;
  trigger: AutomationTrigger;
  triggerParams?: unknown;
  action: AutomationAction;
  actionParams?: unknown;
  /** "Dar assento" cobra assento: a tela confirma, e a API exige a confirmação. */
  confirmSeatCost?: boolean;
}

export interface AutomationView {
  id: string;
  name: string | null;
  trigger: AutomationTrigger;
  triggerParams: Record<string, string>;
  /** O convite, o programa ou a oferta do gatilho, pelo nome. Nulo se sumiu. */
  triggerTarget: { id: string; name: string } | null;
  action: AutomationAction;
  actionParams: Record<string, string>;
  actionTarget: { id: string; name: string } | null;
  enabled: boolean;
  pausedAt: string | null;
  pausedBy: { name: string } | null;
  runCount: number;
  failedCount: number;
  /** As últimas falhas (até 3): quem e por quê, para a equipe resolver. */
  failures: Array<{ memberName: string; error: string; at: string }>;
  createdBy: { name: string } | null;
  createdAt: string;
}

export interface AutomationOptions {
  invites: Array<{ id: string; name: string }>;
  programs: Array<{ id: string; name: string; endsAt: string }>;
  offers: Array<{ id: string; name: string }>;
  templates: Array<{ id: string; name: string }>;
  questionnaires: Array<{ id: string; name: string }>;
  canGrantSeat: boolean;
}

/** Um evento: para quem, e a chave que o torna único para a regra. */
export interface AutomationEvent {
  membershipId: string;
  eventKey: string;
}

/**
 * Automações da equipe (#409, Pn-31): "quando acontece algo, o Fatia faz a
 * próxima tarefa".
 *
 * **Isolamento (sem RLS, ADR 010).** Toda regra é da comunidade da URL: cada id
 * dos parâmetros (convite, programa, oferta, modelo, questionário) é procurado
 * com `groupId` ao criar e de novo ao rodar, e quem recebe é sempre membro
 * ativo dela. O plano e o questionário saem em nome de quem criou a regra,
 * pelas portas de sempre (`PlanSendService.send`, `QuestionnaireService.dispatchTo`
 * com `trigger: 'automation'`), que conferem papel, vínculo ativo e o "só quem
 * acompanha". O assento sai pelo `ProgramService.grantSeat`, com `billing.manage`.
 *
 * **Execução.** O motor lê o banco a cada minuto (entradas, compras pagas, fim
 * de programa, check-in pelo QR) e recebe o check-in na hora por `emit`
 * (`CheckinService.checkin`, #390). O
 * claim é o INSERT do `AutomationRun` com o índice único (regra, pessoa,
 * evento): com várias instâncias, só uma ganha, e o mesmo evento nunca roda
 * duas vezes. Cada execução é isolada: a falha de uma vira linha `FAILED` com
 * o motivo, e as outras seguem. Uma execução parada no meio não é repetida
 * (pode já ter enviado): fica `FAILED` com o aviso. O contador conta as feitas.
 * Regra pausada não roda, e o que aconteceu durante a pausa não roda ao
 * retomar (`activeSince`). A comunidade de demonstração (#412) nunca roda.
 *
 * Administração da comunidade: fica fora do MCP.
 */
@Injectable()
export class AutomationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutomationService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly planSend: PlanSendService,
    private readonly questionnaires: QuestionnaireService,
    private readonly programs: ProgramService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep().catch((err: unknown) =>
        this.logger.warn(
          `Motor das automações falhou: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }, SWEEP_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // ------------------------------------------------------------ painel

  async list(viewerId: string, groupId: string): Promise<AutomationView[]> {
    await this.requireManager(viewerId, groupId);
    const rows = await this.prisma.automation.findMany({
      where: { groupId },
      orderBy: { createdAt: 'asc' },
      include: {
        pausedBy: { select: { name: true } },
        createdBy: { select: { name: true } },
      },
    });
    return this.views(groupId, rows);
  }

  async options(viewerId: string, groupId: string): Promise<AutomationOptions> {
    const m = await this.requireManager(viewerId, groupId);
    const [invites, programs, offers, templates, questionnaires] = await Promise.all([
      this.prisma.groupInvite.findMany({
        where: { groupId, role: GroupRole.MEMBER, email: null, revokedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true, label: true, origin: true, code: true },
      }),
      this.prisma.groupProgram.findMany({
        where: { groupId, canceledAt: null },
        orderBy: { startsAt: 'desc' },
        select: { id: true, name: true, endsAt: true },
      }),
      this.prisma.groupOffer.findMany({
        where: { groupId, status: { not: 'DRAFT' } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, title: true },
      }),
      this.prisma.groupPlanTemplate.findMany({
        where: { groupId, draft: false },
        orderBy: { title: 'asc' },
        select: { id: true, title: true },
      }),
      this.prisma.questionnaire.findMany({
        where: { groupId, ...(m.role === GroupRole.OWNER ? {} : { authorId: viewerId }) },
        orderBy: { title: 'asc' },
        select: { id: true, title: true },
      }),
    ]);
    return {
      invites: invites.map((i) => ({ id: i.id, name: inviteName(i) })),
      programs: programs.map((p) => ({ id: p.id, name: p.name, endsAt: p.endsAt.toISOString() })),
      offers: offers.map((o) => ({ id: o.id, name: o.title })),
      templates: templates.map((t) => ({ id: t.id, name: t.title })),
      questionnaires: questionnaires.map((q) => ({ id: q.id, name: q.title })),
      canGrantSeat: can(m.role, 'billing.manage') && !m.group.isDemo,
    };
  }

  async create(viewerId: string, groupId: string, input: AutomationInput): Promise<AutomationView> {
    const m = await this.requireManager(viewerId, groupId);
    const data = await this.validate(viewerId, groupId, m, input);
    const row = await this.prisma.automation.create({
      data: { ...data, groupId, createdById: viewerId, activeSince: new Date() },
      include: { pausedBy: { select: { name: true } }, createdBy: { select: { name: true } } },
    });
    return (await this.views(groupId, [row]))[0]!;
  }

  /**
   * Mudar nome, gatilho, ação e parâmetros. Valida tudo de novo, como na
   * criação; o contador e as execuções ficam (o que já rodou, rodou).
   *
   * A regra roda em nome de quem a criou (`createdById`), e continua assim
   * quando o dono edita a de outra pessoa: por isso os alvos (questionário,
   * assento) são conferidos contra esse autor, não contra quem edita. Trocar o
   * gatilho ou os parâmetros dele renova o `activeSince`: o que aconteceu antes
   * da troca não dispara (com "dar assento", cobraria).
   */
  async update(
    viewerId: string,
    groupId: string,
    id: string,
    input: Partial<AutomationInput>,
  ): Promise<AutomationView> {
    const m = await this.requireManager(viewerId, groupId);
    const atual = await this.findEditable(viewerId, m, groupId, id);
    const autor = await this.runner(viewerId, m, groupId, atual);
    const merged: AutomationInput = {
      name: input.name === undefined ? atual.name : input.name,
      trigger: input.trigger ?? atual.trigger,
      triggerParams: input.triggerParams ?? (input.trigger ? undefined : atual.triggerParams),
      action: input.action ?? atual.action,
      actionParams: input.actionParams ?? (input.action ? undefined : atual.actionParams),
      confirmSeatCost: input.confirmSeatCost ?? atual.action === AutomationAction.GRANT_SEAT,
    };
    const data = await this.validate(autor.id, groupId, autor.membership, merged);
    const gatilhoMudou =
      data.trigger !== atual.trigger ||
      JSON.stringify(data.triggerParams) !== JSON.stringify(atual.triggerParams);
    const row = await this.prisma.automation.update({
      where: { id: atual.id },
      data: { ...data, ...(gatilhoMudou ? { activeSince: new Date() } : {}) },
      include: { pausedBy: { select: { name: true } }, createdBy: { select: { name: true } } },
    });
    return (await this.views(groupId, [row]))[0]!;
  }

  async pause(viewerId: string, groupId: string, id: string): Promise<AutomationView> {
    const m = await this.requireManager(viewerId, groupId);
    const atual = await this.findEditable(viewerId, m, groupId, id);
    if (atual.enabled) {
      await this.prisma.automation.updateMany({
        where: { id: atual.id, enabled: true },
        data: { enabled: false, pausedById: viewerId, pausedAt: new Date() },
      });
    }
    return this.one(groupId, atual.id);
  }

  async resume(viewerId: string, groupId: string, id: string): Promise<AutomationView> {
    const m = await this.requireManager(viewerId, groupId);
    const atual = await this.findEditable(viewerId, m, groupId, id);
    if (!atual.enabled) {
      await this.prisma.automation.updateMany({
        where: { id: atual.id, enabled: false },
        data: { enabled: true, pausedById: null, pausedAt: null, activeSince: new Date() },
      });
    }
    return this.one(groupId, atual.id);
  }

  async remove(viewerId: string, groupId: string, id: string): Promise<{ removed: true }> {
    const m = await this.requireManager(viewerId, groupId);
    const atual = await this.findEditable(viewerId, m, groupId, id);
    await this.prisma.automation.delete({ where: { id: atual.id } });
    return { removed: true };
  }

  // ------------------------------------------------------------ motor

  /**
   * Uma passada do motor: para cada regra ativa (fora da demo), os eventos
   * desde `activeSince`, e cada um vira no máximo uma execução. Devolve
   * quantas execuções esta instância fez (as que ganhou o claim).
   */
  async sweep(now: Date = new Date()): Promise<number> {
    await this.failStale(now);
    const rules = await this.prisma.automation.findMany({
      where: { enabled: true, group: { isDemo: false } },
    });
    let feitas = 0;
    for (const rule of rules) {
      let events: AutomationEvent[];
      try {
        events = await this.eventsFor(rule, now);
      } catch (err) {
        this.logger.warn(`Eventos da automação ${rule.id} falharam: ${errorText(err)}`);
        continue;
      }
      for (const ev of events) {
        if (await this.fire(rule, ev, now)) feitas += 1;
      }
    }
    return feitas;
  }

  /**
   * A porta para quem emite o evento na hora, sem esperar a passada. O
   * check-in pelo QR (#390, `CheckinService.checkin`) chama aqui com
   * `RECEPTION_CHECKIN`, o id da comunidade e a associação de quem entrou: as
   * regras ativas da comunidade com esse gatilho rodam uma vez por pessoa. Se
   * a chamada se perder, a passada acha a visita no banco. Nunca lança.
   */
  async emit(event: {
    trigger: AutomationTrigger;
    groupId: string;
    membershipId: string;
    ref?: { programId?: string; purchaseId?: string; visitId?: string };
    now?: Date;
  }): Promise<number> {
    const now = event.now ?? new Date();
    try {
      // Só membro ativo desta comunidade: um id de outra nem vira linha.
      const membro = await this.prisma.groupMembership.findFirst({
        where: {
          id: event.membershipId,
          groupId: event.groupId,
          status: MembershipStatus.ACTIVE,
          role: GroupRole.MEMBER,
        },
        select: { id: true },
      });
      if (!membro) return 0;
      const rules = await this.prisma.automation.findMany({
        where: {
          groupId: event.groupId,
          trigger: event.trigger,
          enabled: true,
          group: { isDemo: false },
        },
      });
      let feitas = 0;
      for (const rule of rules) {
        if (
          await this.fire(
            rule,
            {
              membershipId: event.membershipId,
              eventKey: eventKeyOf(event.trigger, event.ref ?? {}),
            },
            now,
          )
        ) {
          feitas += 1;
        }
      }
      return feitas;
    } catch (err) {
      this.logger.warn(`Evento de automação falhou: ${errorText(err)}`);
      return 0;
    }
  }

  /** Quem o gatilho alcança, desde que a regra vale. Só administração, nunca saúde. */
  private async eventsFor(rule: Automation, now: Date): Promise<AutomationEvent[]> {
    const since = new Date(Math.max(rule.activeSince.getTime(), now.getTime() - LOOKBACK_MS));
    const params = rule.triggerParams as Record<string, string>;
    const ativo = {
      groupId: rule.groupId,
      status: MembershipStatus.ACTIVE,
      role: GroupRole.MEMBER,
    };
    let events: AutomationEvent[] = [];
    switch (rule.trigger) {
      case 'MEMBER_JOINED':
      case 'JOINED_VIA_INVITE': {
        const rows = await this.prisma.groupMembership.findMany({
          where: {
            ...ativo,
            joinedAt: { gte: since, lte: now },
            ...(rule.trigger === 'JOINED_VIA_INVITE'
              ? { joinedViaInviteId: params.inviteId ?? '' }
              : {}),
          },
          select: { id: true },
        });
        events = rows.map((r) => ({ membershipId: r.id, eventKey: 'joined' }));
        break;
      }
      case 'PROGRAM_PURCHASED': {
        const compras = await this.prisma.groupOfferPurchase.findMany({
          where: {
            offer: { id: params.offerId ?? '', groupId: rule.groupId },
            status: 'PAID',
            paidAt: { gte: since, lte: now },
            userId: { not: null },
          },
          select: { id: true, userId: true },
        });
        const membros = await this.prisma.groupMembership.findMany({
          where: { ...ativo, userId: { in: compras.map((c) => c.userId!) } },
          select: { id: true, userId: true },
        });
        const porUser = new Map(membros.map((x) => [x.userId, x.id]));
        events = compras.flatMap((c) => {
          const mid = porUser.get(c.userId!);
          return mid
            ? [{ membershipId: mid, eventKey: eventKeyOf(rule.trigger, { purchaseId: c.id }) }]
            : [];
        });
        break;
      }
      case 'PROGRAM_ENDED': {
        const p = await this.prisma.groupProgram.findFirst({
          where: {
            id: params.programId ?? '',
            groupId: rule.groupId,
            canceledAt: null,
            endsAt: { gte: since, lte: now },
          },
          select: { id: true, endsAt: true },
        });
        if (!p) break;
        const assentos = await this.prisma.groupSeatAssignment.findMany({
          where: {
            programId: p.id,
            OR: [{ revokedAt: null }, { revokedAt: { gte: p.endsAt } }],
            membership: ativo,
          },
          select: { membershipId: true },
        });
        events = [...new Set(assentos.map((a) => a.membershipId))].map((membershipId) => ({
          membershipId,
          eventKey: eventKeyOf(rule.trigger, { programId: p.id }),
        }));
        break;
      }
      case 'RECEPTION_CHECKIN': {
        // Só o QR: o registro à mão da recepção não é "entrou pelo QR".
        const visitas = await this.prisma.gymVisit.findMany({
          where: { groupId: rule.groupId, source: 'QR', at: { gte: since, lte: now } },
          select: { userId: true },
        });
        const membros = await this.prisma.groupMembership.findMany({
          where: { ...ativo, userId: { in: [...new Set(visitas.map((v) => v.userId))] } },
          select: { id: true },
        });
        events = membros.map((x) => ({ membershipId: x.id, eventKey: 'checkin' }));
        break;
      }
    }
    if (events.length === 0) return [];
    const ja = await this.prisma.automationRun.findMany({
      where: { automationId: rule.id, membershipId: { in: events.map((e) => e.membershipId) } },
      select: { membershipId: true, eventKey: true },
    });
    const feito = new Set(ja.map((r) => `${r.membershipId}|${r.eventKey}`));
    return events.filter((e) => !feito.has(`${e.membershipId}|${e.eventKey}`));
  }

  /**
   * Uma execução: o claim (INSERT com o índice único), a ação e o resultado.
   * Devolve se esta instância ganhou o claim. Nunca lança: a falha fica na linha.
   */
  private async fire(rule: Automation, ev: AutomationEvent, now: Date): Promise<boolean> {
    let runId: string;
    try {
      const run = await this.prisma.automationRun.create({
        data: {
          automationId: rule.id,
          membershipId: ev.membershipId,
          eventKey: ev.eventKey,
          firedAt: now,
          claimedAt: new Date(),
        },
        select: { id: true },
      });
      runId = run.id;
    } catch (err) {
      // Outra instância (ou outra passada) ganhou: não é falha.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      // A associação sumiu entre a leitura e o claim (FK): nada a fazer.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') return false;
      throw err;
    }

    // Pausada (ou apagada) entre a leitura e o claim: não roda, e não conta.
    const viva = await this.prisma.automation.findFirst({
      where: { id: rule.id, enabled: true },
      select: { id: true },
    });
    if (!viva) {
      await this.prisma.automationRun.deleteMany({ where: { id: runId } });
      return false;
    }

    try {
      const resultRef = await this.execute(rule, ev.membershipId, now);
      await this.prisma.$transaction([
        this.prisma.automationRun.update({
          where: { id: runId },
          data: { status: 'DONE', resultRef, finishedAt: new Date() },
        }),
        this.prisma.automation.update({
          where: { id: rule.id },
          data: { runCount: { increment: 1 } },
        }),
      ]);
    } catch (err) {
      await this.prisma.automationRun
        .update({
          where: { id: runId },
          data: { status: 'FAILED', error: errorText(err), finishedAt: new Date() },
        })
        .catch(() => undefined);
    }
    return true;
  }

  /** A ação, sempre em nome de quem criou e presa à comunidade da regra. */
  private async execute(rule: Automation, membershipId: string, now: Date): Promise<string> {
    if (!rule.createdById) throw new ConflictException('Quem criou a automação saiu do Fatia.');
    const membro = await this.prisma.groupMembership.findFirst({
      where: {
        id: membershipId,
        groupId: rule.groupId,
        status: MembershipStatus.ACTIVE,
        role: GroupRole.MEMBER,
      },
      select: { id: true, userId: true },
    });
    if (!membro) throw new NotFoundException('A pessoa não está mais na comunidade.');
    const params = rule.actionParams as Record<string, string>;
    switch (rule.action) {
      case 'SEND_PLAN': {
        try {
          const r = await this.planSend.send(rule.createdById, rule.groupId, {
            templateId: params.templateId!,
            membershipIds: [membro.id],
            // Sem datas: a pessoa segue no ritmo dela, a partir do aceite.
            schedule: 'FLEXIBLE',
          });
          return r.results[0]!.id;
        } catch (err) {
          if (err instanceof NotFoundException && /membro|member/i.test(err.message)) {
            throw new ConflictException(noLinkMessage());
          }
          if (err instanceof NotFoundException) throw new NotFoundException('O plano foi apagado.');
          throw err;
        }
      }
      case 'SEND_QUESTIONNAIRE': {
        const q = await this.prisma.questionnaire.findFirst({
          where: { id: params.questionnaireId ?? '', groupId: rule.groupId },
          select: { id: true },
        });
        if (!q) throw new NotFoundException('O questionário foi apagado.');
        const r = await this.questionnaires.dispatchTo(q.id, [{ userId: membro.userId }], {
          authorId: rule.createdById,
          trigger: 'automation',
          now,
        });
        if (r.sent === 0) throw new ConflictException(noLinkMessage());
        return r.dispatchId;
      }
      case 'GRANT_SEAT':
        return this.programs.grantSeat(
          rule.createdById,
          rule.groupId,
          params.programId ?? '',
          membro.id,
          now,
        );
    }
  }

  /** Parada no meio (instância caiu): não repete, para não mandar duas vezes. */
  private async failStale(now: Date): Promise<void> {
    await this.prisma.automationRun.updateMany({
      where: { status: 'PENDING', claimedAt: { lt: new Date(now.getTime() - STALE_MS) } },
      data: { status: 'FAILED', error: INTERRUPTED, finishedAt: now },
    });
  }

  // ------------------------------------------------------------ apoio

  private async requireManager(viewerId: string, groupId: string) {
    const m = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId: viewerId } },
      select: { role: true, status: true, group: { select: { isDemo: true } } },
    });
    if (!m || m.status !== MembershipStatus.ACTIVE) throw new NotFoundException('Group not found');
    assertGroupAction(m, 'automation.manage', FORBIDDEN);
    return m;
  }

  /** O profissional mexe só nas regras que criou; o dono, em todas. */
  private async findEditable(
    viewerId: string,
    m: { role: GroupRole },
    groupId: string,
    id: string,
  ): Promise<Automation> {
    const row = await this.find(groupId, id);
    if (row.createdById !== viewerId && m.role !== GroupRole.OWNER) {
      throw new ForbiddenException('Só quem criou a automação, ou o dono, mexe nela.');
    }
    return row;
  }

  /** Em nome de quem a regra roda: o autor, ativo na comunidade. */
  private async runner(
    viewerId: string,
    m: { role: GroupRole; group: { isDemo: boolean } },
    groupId: string,
    rule: Automation,
  ) {
    if (rule.createdById === viewerId) return { id: viewerId, membership: m };
    const a = rule.createdById
      ? await this.prisma.groupMembership.findUnique({
          where: { groupId_userId: { groupId, userId: rule.createdById } },
          select: { role: true, status: true, group: { select: { isDemo: true } } },
        })
      : null;
    if (!a || a.status !== MembershipStatus.ACTIVE) {
      throw new ConflictException('Quem criou a automação saiu da comunidade. Crie outra.');
    }
    return { id: rule.createdById!, membership: a };
  }

  private async find(groupId: string, id: string): Promise<Automation> {
    const row = await this.prisma.automation.findFirst({ where: { id, groupId } });
    if (!row) throw new NotFoundException(NOT_FOUND);
    return row;
  }

  private async one(groupId: string, id: string): Promise<AutomationView> {
    const row = await this.prisma.automation.findFirstOrThrow({
      where: { id, groupId },
      include: { pausedBy: { select: { name: true } }, createdBy: { select: { name: true } } },
    });
    return (await this.views(groupId, [row]))[0]!;
  }

  /**
   * Cada id dos parâmetros procurado nesta comunidade; o questionário só do
   * autor ou do dono; o assento só com `billing.manage` e a confirmação do custo.
   * `authorId` e `m` são de quem a regra roda em nome (o autor), não de quem edita.
   */
  private async validate(
    authorId: string,
    groupId: string,
    m: { role: GroupRole; group: { isDemo: boolean } },
    input: AutomationInput,
  ) {
    if (!Object.values(AutomationTrigger).includes(input.trigger)) {
      throw new BadRequestException('Escolha o gatilho.');
    }
    if (!Object.values(AutomationAction).includes(input.action)) {
      throw new BadRequestException('Escolha a ação.');
    }
    const name = input.name?.trim() || null;
    if (name && [...name].length > MAX_AUTOMATION_NAME) {
      throw new BadRequestException(`O nome vai até ${MAX_AUTOMATION_NAME} caracteres.`);
    }
    const triggerParams = parseTriggerParams(input.trigger, input.triggerParams);
    const actionParams = parseActionParams(input.action, input.actionParams);

    const achou = async (q: Promise<unknown>, msg: string) => {
      if (!(await q)) throw new NotFoundException(msg);
    };
    if (triggerParams.inviteId) {
      await achou(
        this.prisma.groupInvite.findFirst({
          where: { id: triggerParams.inviteId, groupId, role: GroupRole.MEMBER },
          select: { id: true },
        }),
        'Link de convite não encontrado.',
      );
    }
    if (triggerParams.programId) {
      await achou(
        this.prisma.groupProgram.findFirst({
          where: { id: triggerParams.programId, groupId },
          select: { id: true },
        }),
        'Programa não encontrado.',
      );
    }
    if (triggerParams.offerId) {
      await achou(
        this.prisma.groupOffer.findFirst({
          where: { id: triggerParams.offerId, groupId },
          select: { id: true },
        }),
        'Programa à venda não encontrado.',
      );
    }
    switch (input.action) {
      case 'SEND_PLAN': {
        const t = await this.prisma.groupPlanTemplate.findFirst({
          where: { id: actionParams.templateId, groupId },
          select: { draft: true },
        });
        if (!t) throw new NotFoundException('Plano não encontrado.');
        if (t.draft) throw new ConflictException('Termine o rascunho do plano antes.');
        break;
      }
      case 'SEND_QUESTIONNAIRE': {
        const q = await this.prisma.questionnaire.findFirst({
          where: { id: actionParams.questionnaireId, groupId },
          select: { authorId: true },
        });
        if (!q) throw new NotFoundException('Questionário não encontrado.');
        if (q.authorId !== authorId && m.role !== GroupRole.OWNER) {
          throw new ForbiddenException(
            'Só quem montou o questionário, ou o dono, o usa numa automação.',
          );
        }
        break;
      }
      case 'GRANT_SEAT': {
        assertGroupAction(m, 'billing.manage', 'Só o dono dá assento por automação.');
        if (input.confirmSeatCost !== true) {
          throw new BadRequestException('Confirme que cada assento dado é cobrado.');
        }
        const p = await this.prisma.groupProgram.findFirst({
          where: { id: actionParams.programId, groupId, canceledAt: null },
          select: { id: true },
        });
        if (!p) throw new NotFoundException('Programa não encontrado.');
        break;
      }
    }
    return {
      name,
      trigger: input.trigger,
      triggerParams: triggerParams as Prisma.InputJsonValue,
      action: input.action,
      actionParams: actionParams as Prisma.InputJsonValue,
    };
  }

  private async views(
    groupId: string,
    rows: Array<
      Automation & { pausedBy: { name: string } | null; createdBy: { name: string } | null }
    >,
  ): Promise<AutomationView[]> {
    if (rows.length === 0) return [];
    const ids = (k: string, src: 'triggerParams' | 'actionParams') =>
      rows.map((r) => (r[src] as Record<string, string>)[k]).filter((x): x is string => !!x);
    const [invites, programs, offers, templates, questionnaires, failures, failedCounts] =
      await Promise.all([
        this.prisma.groupInvite.findMany({
          where: { groupId, id: { in: ids('inviteId', 'triggerParams') } },
          select: { id: true, label: true, origin: true, code: true },
        }),
        this.prisma.groupProgram.findMany({
          where: {
            groupId,
            id: { in: [...ids('programId', 'triggerParams'), ...ids('programId', 'actionParams')] },
          },
          select: { id: true, name: true },
        }),
        this.prisma.groupOffer.findMany({
          where: { groupId, id: { in: ids('offerId', 'triggerParams') } },
          select: { id: true, title: true },
        }),
        this.prisma.groupPlanTemplate.findMany({
          where: { groupId, id: { in: ids('templateId', 'actionParams') } },
          select: { id: true, title: true },
        }),
        this.prisma.questionnaire.findMany({
          where: { groupId, id: { in: ids('questionnaireId', 'actionParams') } },
          select: { id: true, title: true },
        }),
        this.prisma.automationRun.findMany({
          where: { automationId: { in: rows.map((r) => r.id) }, status: 'FAILED' },
          orderBy: { firedAt: 'desc' },
          take: 3 * rows.length,
          select: {
            automationId: true,
            error: true,
            firedAt: true,
            membership: { select: { user: { select: { name: true } } } },
          },
        }),
        this.prisma.automationRun.groupBy({
          by: ['automationId'],
          where: { automationId: { in: rows.map((r) => r.id) }, status: 'FAILED' },
          _count: { _all: true },
        }),
      ]);
    const nomes = new Map<string, string>([
      ...invites.map((i) => [i.id, inviteName(i)] as const),
      ...programs.map((p) => [p.id, p.name] as const),
      ...offers.map((o) => [o.id, o.title] as const),
      ...templates.map((t) => [t.id, t.title] as const),
      ...questionnaires.map((q) => [q.id, q.title] as const),
    ]);
    const alvo = (params: Record<string, string>) => {
      const id = Object.values(params)[0];
      if (!id) return null;
      const name = nomes.get(id);
      return name ? { id, name } : null;
    };
    const contagem = new Map(failedCounts.map((f) => [f.automationId, f._count._all]));
    return rows.map((r) => {
      const tp = r.triggerParams as Record<string, string>;
      const ap = r.actionParams as Record<string, string>;
      return {
        id: r.id,
        name: r.name,
        trigger: r.trigger,
        triggerParams: tp,
        triggerTarget: alvo(tp),
        action: r.action,
        actionParams: ap,
        actionTarget: alvo(ap),
        enabled: r.enabled,
        pausedAt: r.pausedAt?.toISOString() ?? null,
        pausedBy: r.pausedBy ? { name: r.pausedBy.name } : null,
        runCount: r.runCount,
        failedCount: contagem.get(r.id) ?? 0,
        failures: failures
          .filter((f) => f.automationId === r.id)
          .slice(0, 3)
          .map((f) => ({
            memberName: f.membership.user.name,
            error: f.error ?? '',
            at: f.firedAt.toISOString(),
          })),
        createdBy: r.createdBy ? { name: r.createdBy.name } : null,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }
}

function inviteName(i: { label: string | null; origin: string | null; code: string | null }) {
  if (i.label) return i.label;
  if (i.origin === 'QR' || i.code) return 'QR';
  return 'Link de convite';
}

function noLinkMessage(): string {
  return 'A pessoa ainda não liberou o acompanhamento para quem criou a automação.';
}

function errorText(err: unknown): string {
  if (err instanceof HttpException) return err.message;
  return 'Não deu certo desta vez.';
}
