import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiPaidBy,
  ConversationKind,
  MembershipStatus,
  Prisma,
  type GroupRole,
} from '@prisma/client';
import { AiConsentService } from '../chat/consent/ai-consent.service';
import { HostedAiService, STAFF_ASSISTANT_FEATURE } from '../ai/hosted-ai.service';
import { PrismaService } from '../common/prisma.service';
import { quotaRenewsOn, quotaState, usageMonth } from '../integrations/api-key';
import { dayBoundsInTz } from '../progress/helpers/date-tz';
import { assertAllowedInDemo, can } from '../sharing/permissions';
import { StaffToolsService } from './staff-tools.service';
import {
  STAFF_CONVERSATION_RETENTION_DAYS,
  STAFF_HISTORY_LIMIT,
  STAFF_MONTHLY_MICROS_DEFAULT,
  STAFF_TURN_RESERVE_MICROS_DEFAULT,
  type StaffActionView,
  type StaffAssistantState,
  type StaffCard,
  type StaffCardView,
  type StaffConversationItem,
  type StaffConversationView,
  type StaffMessageView,
  type StaffQuotaView,
  type StaffStepView,
  type StaffTurnView,
} from './staff-assistant.types';

const DAY_MS = 86_400_000;

/** A reserva de um turno em andamento no `AiUsage` (#411, revisão do #513). */
const STAFF_RESERVE_FEATURE = 'staff_assistant_reserve';
/** Turno que não acertou a reserva em 10 min caiu no meio: ela deixa de contar. */
const RESERVE_TTL_MS = 10 * 60 * 1000;
const TITLE_MAX = 60;

interface Viewer {
  role: GroupRole;
  isOwner: boolean;
  ownerId: string;
  name: string;
  groupName: string;
  timezone: string;
}

interface StoredMeta {
  cards?: StaffCard[];
}

/**
 * O assistente da equipe no painel (#411, Pn-36): aceite, conversas, cota do
 * mês e o turno. As conversas são `Conversation` com `kind=STAFF` e
 * `staffGroupId`; cada uma é só de quem perguntou (nem o dono lê a de outro),
 * some do `/chat` do aluno e vive 90 dias.
 */
@Injectable()
export class StaffAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: HostedAiService,
    private readonly tools: StaffToolsService,
    private readonly consent: AiConsentService,
    private readonly config: ConfigService,
  ) {}

  // ---------------------------------------------------------------- aceite

  async state(userId: string, groupId: string): Promise<StaffAssistantState> {
    const v = await this.viewer(userId, groupId);
    const canUse = can(v.role, 'assistant.use');
    const [mine, owner] = await Promise.all([
      this.consentOf(userId, groupId),
      v.isOwner ? null : this.consentOf(v.ownerId, groupId),
    ]);
    return {
      canUse,
      accepted: canUse && mine !== null,
      acceptedAt: canUse ? (mine?.acceptedAt ?? null) : null,
      ownerEnabled: v.isOwner ? mine !== null : owner !== null,
      isOwner: v.isOwner,
      quota: canUse ? await this.quota(groupId, v.timezone) : null,
      retentionDays: STAFF_CONVERSATION_RETENTION_DAYS,
      provider: (await this.consent.status(userId)).processor.provider,
    };
  }

  /**
   * "Ligar o assistente" (Pn-36b). Por pessoa e comunidade; o dono liga
   * primeiro, e só então o resto da equipe aceita (decisão da issue).
   */
  async accept(userId: string, groupId: string): Promise<StaffAssistantState> {
    const v = await this.requireUse(userId, groupId);
    if (!v.isOwner && !(await this.consentOf(v.ownerId, groupId))) {
      throw new ConflictException({
        code: 'STAFF_ASSISTANT_OWNER_FIRST',
        message: 'O dono da comunidade ainda não ligou o assistente.',
      });
    }
    await this.prisma.staffAssistantConsent.upsert({
      where: { userId_groupId: { userId, groupId } },
      create: { userId, groupId },
      update: {},
    });
    return this.state(userId, groupId);
  }

  // ---------------------------------------------------------------- conversas

  async list(userId: string, groupId: string, q?: string): Promise<StaffConversationItem[]> {
    await this.requireUse(userId, groupId);
    const termo = q?.trim();
    const rows = await this.prisma.conversation.findMany({
      where: {
        userId,
        kind: ConversationKind.STAFF,
        staffGroupId: groupId,
        ...(termo ? { title: { contains: termo, mode: Prisma.QueryMode.insensitive } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      select: { id: true, title: true, updatedAt: true },
    });
    return rows.map((r) => ({ id: r.id, title: r.title ?? 'Conversa', updatedAt: r.updatedAt }));
  }

  async get(userId: string, groupId: string, id: string): Promise<StaffConversationView> {
    await this.requireUse(userId, groupId);
    const c = await this.prisma.conversation.findFirst({
      where: { id, userId, kind: ConversationKind.STAFF, staffGroupId: groupId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!c) throw new NotFoundException('Conversa não encontrada');
    const actionIds = c.messages.flatMap((m) =>
      ((m.metadata as StoredMeta | null)?.cards ?? []).flatMap((k) =>
        k.type === 'action' ? [k.actionId] : [],
      ),
    );
    const actions = await this.tools.views(userId, actionIds);
    return {
      id: c.id,
      title: c.title ?? 'Conversa',
      messages: c.messages.map((m) => this.messageView(m, actions)),
    };
  }

  async rename(userId: string, groupId: string, id: string, title: string) {
    await this.requireUse(userId, groupId);
    const { count } = await this.prisma.conversation.updateMany({
      where: { id, userId, kind: ConversationKind.STAFF, staffGroupId: groupId },
      data: { title: title.trim().slice(0, TITLE_MAX) || 'Conversa' },
    });
    if (count === 0) throw new NotFoundException('Conversa não encontrada');
    return { id, title };
  }

  async remove(userId: string, groupId: string, id: string): Promise<void> {
    await this.requireUse(userId, groupId);
    const { count } = await this.prisma.conversation.deleteMany({
      where: { id, userId, kind: ConversationKind.STAFF, staffGroupId: groupId },
    });
    if (count === 0) throw new NotFoundException('Conversa não encontrada');
  }

  /** Apaga as conversas da equipe paradas há mais de 90 dias. */
  async purge(now: Date = new Date()): Promise<number> {
    const limite = new Date(now.getTime() - STAFF_CONVERSATION_RETENTION_DAYS * DAY_MS);
    const { count } = await this.prisma.conversation.deleteMany({
      where: { kind: ConversationKind.STAFF, updatedAt: { lt: limite } },
    });
    return count;
  }

  // ---------------------------------------------------------------- turno

  /**
   * Um turno: aceite, cota do mês da equipe, a conversa (nova ou de quem
   * pergunta), o agente e a gravação. O id da conversa nova vem do cliente,
   * como no chat do aluno; um id que já é de outra pessoa ou de outro tipo é
   * 404, e não uma conversa nova por cima.
   */
  async send(
    userId: string,
    groupId: string,
    bearer: string,
    input: { conversationId: string; message: string },
  ): Promise<StaffTurnView> {
    const v = await this.requireUse(userId, groupId);
    if (!(await this.consentOf(userId, groupId))) {
      throw new ForbiddenException({
        code: 'STAFF_ASSISTANT_CONSENT_REQUIRED',
        message: 'Ligue o assistente antes de conversar.',
      });
    }
    const reserva = await this.reserveQuota(userId, groupId, v.timezone);
    try {
      return await this.turn(userId, groupId, bearer, v, input);
    } finally {
      // O custo real já entrou (ou o turno falhou e o parcial entrou): a
      // reserva sai. Se o processo cair aqui, ela vence sozinha (RESERVE_TTL_MS).
      await this.prisma.aiUsage.deleteMany({ where: { id: reserva } });
    }
  }

  private async turn(
    userId: string,
    groupId: string,
    bearer: string,
    v: Viewer,
    input: { conversationId: string; message: string },
  ): Promise<StaffTurnView> {
    const texto = input.message.trim();
    const conversa = await this.openConversation(userId, groupId, input.conversationId, texto);
    const history = await this.prisma.message.findMany({
      where: { conversationId: conversa.id },
      orderBy: { createdAt: 'desc' },
      take: STAFF_HISTORY_LIMIT,
      select: { role: true, content: true },
    });
    await this.prisma.message.create({
      data: { conversationId: conversa.id, role: 'user', content: texto },
    });
    const reply = await this.ai.staffTurn(userId, groupId, {
      bearer,
      conversationId: conversa.id,
      group: { id: groupId, name: v.groupName },
      viewer: { name: v.name, role: v.role },
      timezone: v.timezone,
      history: history.reverse().map((m) => ({ role: m.role, content: m.content })),
      message: texto,
    });
    const steps: StaffStepView[] = reply.steps.map((s) => ({
      tool: s.tool,
      label: s.label,
      ok: s.ok,
    }));
    const cards = await this.trustedCards(
      userId,
      conversa.id,
      reply.steps.map((s) => s.card),
    );
    const salvo = await this.prisma.message.create({
      data: {
        conversationId: conversa.id,
        role: 'assistant',
        content: reply.text,
        tools: steps as unknown as Prisma.InputJsonValue,
        metadata: { cards } as unknown as Prisma.InputJsonValue,
      },
    });
    await this.prisma.conversation.update({
      where: { id: conversa.id },
      data: { updatedAt: new Date() },
    });
    const actions = await this.tools.views(
      userId,
      cards.flatMap((k) => (k.type === 'action' ? [k.actionId] : [])),
    );
    return {
      conversationId: conversa.id,
      title: conversa.title ?? 'Conversa',
      message: this.messageView(salvo, actions),
    };
  }

  // ---------------------------------------------------------------- apoio

  private async openConversation(
    userId: string,
    groupId: string,
    id: string,
    texto: string,
  ): Promise<{ id: string; title: string | null }> {
    const atual = await this.prisma.conversation.findUnique({
      where: { id },
      select: { id: true, title: true, userId: true, kind: true, staffGroupId: true },
    });
    if (atual) {
      if (
        atual.userId !== userId ||
        atual.kind !== ConversationKind.STAFF ||
        atual.staffGroupId !== groupId
      ) {
        throw new NotFoundException('Conversa não encontrada');
      }
      return atual;
    }
    const titulo = texto.replace(/\s+/g, ' ').slice(0, TITLE_MAX);
    return this.prisma.conversation.create({
      data: {
        id,
        userId,
        kind: ConversationKind.STAFF,
        staffGroupId: groupId,
        title: titulo,
      },
      select: { id: true, title: true },
    });
  }

  /**
   * Os cartões que o agente repassou, só com a forma conhecida. A ação só
   * entra se for desta pessoa e desta conversa: o cartão mostra o que está
   * no banco, nunca o que o agente disse que está.
   */
  private async trustedCards(
    userId: string,
    conversationId: string,
    raw: unknown[],
  ): Promise<StaffCard[]> {
    const out: StaffCard[] = [];
    for (const c of raw) {
      if (!c || typeof c !== 'object') continue;
      const card = c as Record<string, unknown>;
      if (card.type === 'action' && typeof card.actionId === 'string') {
        const own = await this.prisma.staffAssistantAction.findFirst({
          where: { id: card.actionId, userId, conversationId },
          select: { id: true },
        });
        if (own) out.push({ type: 'action', actionId: own.id });
      } else if (card.type === 'at_risk' && Array.isArray(card.rows)) {
        out.push({
          type: 'at_risk',
          riskDays: Number(card.riskDays) || 0,
          rows: card.rows.slice(0, 50).flatMap((r) => {
            const row = r as Record<string, unknown>;
            if (typeof row.membershipId !== 'string' || typeof row.name !== 'string') return [];
            return [
              {
                membershipId: row.membershipId,
                name: row.name.slice(0, 120),
                days: Number(row.days) || 0,
                signal: String(row.signal ?? ''),
                whatsapp: typeof row.whatsapp === 'string' ? row.whatsapp : null,
              },
            ];
          }),
        });
      } else if (card.type === 'invites' && Array.isArray(card.rows)) {
        out.push({
          type: 'invites',
          rows: card.rows.slice(0, 50).flatMap((r) => {
            const row = r as Record<string, unknown>;
            if (typeof row.email !== 'string') return [];
            return [
              { email: row.email, status: String(row.status ?? ''), days: Number(row.days) || 0 },
            ];
          }),
        });
      }
    }
    return out;
  }

  private messageView(
    m: {
      id: string;
      role: 'user' | 'assistant';
      content: string;
      tools: Prisma.JsonValue;
      metadata: Prisma.JsonValue;
      createdAt: Date;
    },
    actions: Map<string, StaffActionView>,
  ): StaffMessageView {
    const steps = Array.isArray(m.tools) ? (m.tools as unknown as StaffStepView[]) : [];
    const cards = ((m.metadata as StoredMeta | null)?.cards ?? []).flatMap((k): StaffCardView[] => {
      if (k.type !== 'action') return [k];
      const a = actions.get(k.actionId);
      return a ? [{ type: 'action', action: a }] : [];
    });
    return { id: m.id, role: m.role, content: m.content, steps, cards, createdAt: m.createdAt };
  }

  private limit(): number {
    const raw = Number(this.config.get<string>('STAFF_ASSISTANT_MONTHLY_MICROS', ''));
    return Number.isFinite(raw) && raw > 0 ? raw : STAFF_MONTHLY_MICROS_DEFAULT;
  }

  /**
   * O gasto do mês mais as reservas dos turnos em andamento. Reserva antiga é
   * de um processo que caiu: deixa de contar depois de `RESERVE_TTL_MS`.
   */
  private async spent(
    groupId: string,
    timezone: string,
    now: Date,
    db: Pick<PrismaService, 'aiUsage'> = this.prisma,
  ): Promise<number> {
    const month = usageMonth(now, timezone);
    const { start } = dayBoundsInTz(`${month}-01`, timezone);
    const agg = await db.aiUsage.aggregate({
      _sum: { costMicros: true },
      where: {
        groupId,
        OR: [
          { feature: STAFF_ASSISTANT_FEATURE, createdAt: { gte: start } },
          {
            feature: STAFF_RESERVE_FEATURE,
            createdAt: { gte: new Date(now.getTime() - RESERVE_TTL_MS) },
          },
        ],
      },
    });
    return agg._sum.costMicros ?? 0;
  }

  /**
   * Confere a cota e reserva o custo estimado do turno, numa transação com
   * trava por comunidade: turnos concorrentes passam um de cada vez pela
   * conta, e cada um já vê a reserva dos outros. Sem isso, cinco turnos ao
   * mesmo tempo liam o mesmo gasto e passavam todos do teto (revisão do #513).
   * A reserva é o menor entre a estimativa e o que resta, e sai quando o
   * custo real entra.
   */
  private async reserveQuota(userId: string, groupId: string, timezone: string): Promise<string> {
    const limit = this.limit();
    const estimate = this.turnEstimate();
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`staff-assistant-quota:${groupId}`}))`;
      const used = await this.spent(groupId, timezone, now, tx);
      if (used >= limit) return null;
      const r = await tx.aiUsage.create({
        data: {
          userId,
          groupId,
          feature: STAFF_RESERVE_FEATURE,
          model: '',
          costMicros: Math.min(estimate, limit - used),
          pricingKnown: true,
          paidBy: AiPaidBy.GROUP,
        },
        select: { id: true },
      });
      return r.id;
    });
    if (result === null) {
      const renewsOn = quotaRenewsOn(usageMonth(now, timezone));
      throw new HttpException(
        {
          code: 'STAFF_ASSISTANT_QUOTA',
          message: `A cota do mês do assistente acabou. Renova em ${renewsOn}.`,
          renewsOn,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return result;
  }

  private turnEstimate(): number {
    const raw = Number(this.config.get<string>('STAFF_ASSISTANT_TURN_RESERVE_MICROS', ''));
    return Number.isFinite(raw) && raw > 0 ? raw : STAFF_TURN_RESERVE_MICROS_DEFAULT;
  }

  private async quota(
    groupId: string,
    timezone: string,
    now = new Date(),
  ): Promise<StaffQuotaView> {
    const limit = this.limit();
    const used = await this.spent(groupId, timezone, now);
    return {
      usedPercent: Math.min(100, Math.round((used / limit) * 100)),
      renewsOn: quotaRenewsOn(usageMonth(now, timezone)),
      state: quotaState(used, limit),
    };
  }

  private consentOf(userId: string, groupId: string) {
    return this.prisma.staffAssistantConsent.findUnique({
      where: { userId_groupId: { userId, groupId } },
      select: { acceptedAt: true },
    });
  }

  private async requireUse(userId: string, groupId: string): Promise<Viewer> {
    const v = await this.viewer(userId, groupId);
    if (!can(v.role, 'assistant.use')) {
      throw new ForbiddenException('Seu papel nesta comunidade não usa o assistente');
    }
    return v;
  }

  private async viewer(userId: string, groupId: string): Promise<Viewer> {
    const m = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: {
        role: true,
        status: true,
        user: { select: { name: true } },
        group: { select: { name: true, ownerId: true, timezone: true, isDemo: true } },
      },
    });
    if (!m || m.status !== MembershipStatus.ACTIVE) throw new NotFoundException('Group not found');
    // A demo (#412) não gasta IA: nem o estado abre, para a tela dizer por quê.
    assertAllowedInDemo(m.group, 'assistant.use');
    return {
      role: m.role,
      isOwner: m.group.ownerId === userId,
      ownerId: m.group.ownerId,
      name: m.user.name ?? '',
      groupName: m.group.name,
      timezone: m.group.timezone,
    };
  }
}
