import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipStatus, Prisma, StaffActionStatus, type GroupRole } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../common/prisma.service';
import { InviteService } from '../sharing/invite.service';
import { can, type GroupAction } from '../sharing/permissions';
import { PlanSendService } from '../sharing/plan-send.service';
import { ReviewService } from '../sharing/review.service';
import {
  STAFF_ACTION_TTL_MS,
  type StaffActionView,
  type StaffRecipient,
  type StaffToolResult,
} from './staff-assistant.types';

/**
 * As tools do assistente da equipe (#411, Pn-36d), executadas aqui com a
 * identidade de quem pergunta. O agente Python só escolhe a tool e os
 * argumentos; quem decide o que a pessoa vê são os services de sempre
 * (`ReviewService`, `PlanSendService`, `InviteService`), com o vínculo, o
 * `ProfessionalAccessLog` e a matriz de `PERMISSIONS.md`.
 *
 * O que nunca entra por argumento: `userId`, `groupId` e `conversationId`.
 * Os três vêm da rota e do token; um campo a mais no JSON do modelo é
 * descartado pelo `strip` do Zod. Escrever não é tool: `propose_send_plan`
 * só monta o cartão, e quem envia é o "Confirmar" (`confirm`).
 */
const SCHEMAS = {
  list_at_risk: z.object({}).strip(),
  find_members: z.object({ query: z.string().trim().max(80).default('') }).strip(),
  list_library_plans: z.object({ query: z.string().trim().max(80).default('') }).strip(),
  list_pending_invites: z.object({}).strip(),
  propose_send_plan: z
    .object({
      templateId: z.string().uuid(),
      membershipIds: z.array(z.string().uuid()).min(1).max(20),
    })
    .strip(),
} as const;

export type StaffToolName = keyof typeof SCHEMAS;
export const STAFF_TOOL_NAMES = Object.keys(SCHEMAS) as StaffToolName[];
/** Para o guarda de `tool-user-scoping.spec.ts`: os campos que cada tool aceita. */
export const STAFF_TOOL_FIELDS: Record<StaffToolName, string[]> = Object.fromEntries(
  STAFF_TOOL_NAMES.map((n) => [n, Object.keys(SCHEMAS[n].shape)]),
) as Record<StaffToolName, string[]>;

/** A ação própria de cada tool, além do `assistant.use` da rota. */
const ACTION: Record<StaffToolName, GroupAction> = {
  list_at_risk: 'panel.review',
  find_members: 'member.plans',
  list_library_plans: 'content.read',
  list_pending_invites: 'invite.create',
  propose_send_plan: 'member.plans',
};

/** Como a tela nomeia o passo ("Consultei 2 coisas"). */
const LABEL: Record<StaffToolName, string> = {
  list_at_risk: 'Quem está em risco',
  find_members: 'Pessoas que você acompanha',
  list_library_plans: 'Planos da biblioteca',
  list_pending_invites: 'Convites sem aceite',
  propose_send_plan: 'Enviar plano',
};

const SEM_PAPEL = 'Seu papel nesta comunidade não usa esta ferramenta';

interface SendPlanPayload {
  templateId: string;
  membershipIds: string[];
  /** O que o cartão mostra, congelado na hora do pedido. */
  planTitle: string;
  planKind: 'WORKOUT' | 'NUTRITION';
  recipients: StaffRecipient[];
}

/** Sem acento e em minúsculas, para "hugo" achar "Hugo Matos" e "joao" achar "João". */
function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

@Injectable()
export class StaffToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly review: ReviewService,
    private readonly sends: PlanSendService,
    private readonly invites: InviteService,
  ) {}

  /**
   * Roda uma tool. `conversationId` é a conversa da equipe que está no turno:
   * tem de ser de quem chama e desta comunidade, senão 404.
   */
  async run(
    userId: string,
    groupId: string,
    conversationId: string,
    name: string,
    rawArgs: unknown,
  ): Promise<StaffToolResult> {
    if (!(name in SCHEMAS)) throw new NotFoundException('Ferramenta não encontrada');
    const tool = name as StaffToolName;
    await this.ownConversation(userId, groupId, conversationId);
    const role = await this.roleOf(userId, groupId);
    if (!can(role, ACTION[tool])) throw new ForbiddenException(SEM_PAPEL);
    const parsed = SCHEMAS[tool].safeParse(rawArgs ?? {});
    if (!parsed.success) {
      throw new BadRequestException(`Argumentos inválidos: ${parsed.error.issues[0]?.message}`);
    }
    const args = parsed.data as Record<string, unknown>;
    const label = LABEL[tool];
    switch (tool) {
      case 'list_at_risk':
        return { label, ...(await this.atRisk(userId, groupId)) };
      case 'find_members':
        return { label, result: await this.findMembers(userId, groupId, String(args.query)) };
      case 'list_library_plans':
        return { label, result: await this.libraryPlans(groupId, String(args.query)) };
      case 'list_pending_invites':
        return { label, ...(await this.pendingInvites(userId, groupId)) };
      case 'propose_send_plan':
        return {
          label,
          ...(await this.proposeSendPlan(
            userId,
            groupId,
            conversationId,
            args as z.infer<(typeof SCHEMAS)['propose_send_plan']>,
          )),
        };
    }
  }

  // ---------------------------------------------------------------- Consultar

  private async atRisk(userId: string, groupId: string) {
    const view = await this.review.atRisk(userId, groupId);
    // Só quem compartilha com quem olha está aqui (`riskRows` lê pela porta do
    // vínculo, com log): "só quem compartilha aparece por nome".
    const rows = view.rows.map((r) => ({
      membershipId: r.membershipId,
      name: r.name,
      days: r.days,
      signal: r.signal,
      whatsapp: r.whatsapp,
    }));
    return {
      result: {
        riskDays: view.riskDays,
        people: rows.map(({ whatsapp: _w, ...r }) => r),
        note: 'Só aparece quem compartilha com você. Não mostre telefone no texto: o cartão já mostra.',
      },
      card: { type: 'at_risk' as const, riskDays: view.riskDays, rows },
    };
  }

  private async findMembers(userId: string, groupId: string, query: string) {
    const { recipients } = await this.sends.recipients(userId, groupId);
    const q = fold(query);
    const people = recipients
      .filter((r) => !q || fold(r.name).includes(q))
      .slice(0, 15)
      .map((r) => ({ membershipId: r.membershipId, name: r.name, hasPlan: r.hasPlan }));
    return { people, note: 'Só as pessoas que compartilham com você.' };
  }

  private async libraryPlans(groupId: string, query: string) {
    const rows = await this.prisma.groupPlanTemplate.findMany({
      where: {
        groupId,
        draft: false,
        ...(query ? { title: { contains: query, mode: Prisma.QueryMode.insensitive } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: { id: true, title: true, kind: true, schedule: true },
    });
    return {
      plans: rows.map((t) => ({
        templateId: t.id,
        title: t.title,
        kind: t.kind,
        schedule: t.schedule,
      })),
    };
  }

  private async pendingInvites(userId: string, groupId: string) {
    const now = new Date();
    const page = await this.invites.pending(userId, groupId, { page: 1 }, now);
    const rows = page.items.slice(0, 20).map((i) => ({
      email: i.email,
      status: i.status,
      days: Math.floor((now.getTime() - (i.lastSentAt ?? i.invitedAt).getTime()) / 86_400_000),
    }));
    return {
      result: { total: page.total, invites: rows },
      card: { type: 'invites' as const, rows },
    };
  }

  // ---------------------------------------------------------------- Agir

  /**
   * Monta o cartão "Enviar plano". Nada é enviado aqui: o plano tem de ser da
   * biblioteca desta comunidade e cada pessoa tem de estar na lista de quem
   * quem pede pode mandar (`PlanSendService.recipients`, com vínculo ativo).
   */
  private async proposeSendPlan(
    userId: string,
    groupId: string,
    conversationId: string,
    args: { templateId: string; membershipIds: string[] },
  ) {
    const tpl = await this.prisma.groupPlanTemplate.findFirst({
      where: { id: args.templateId, groupId },
      select: { id: true, title: true, kind: true, draft: true },
    });
    if (!tpl) throw new NotFoundException('Plano não encontrado na biblioteca');
    if (tpl.draft) throw new ConflictException('Esse plano ainda é rascunho.');
    const { recipients } = await this.sends.recipients(userId, groupId, tpl.id);
    const byId = new Map(recipients.map((r) => [r.membershipId, r]));
    const ids = [...new Set(args.membershipIds)];
    const fora = ids.filter((id) => !byId.has(id));
    if (fora.length > 0) {
      throw new ForbiddenException(
        'Alguém da lista não compartilha com você. Só dá para mandar a quem você acompanha.',
      );
    }
    const payload: SendPlanPayload = {
      templateId: tpl.id,
      membershipIds: ids,
      planTitle: tpl.title,
      planKind: tpl.kind,
      recipients: ids.map((id) => ({ membershipId: id, name: byId.get(id)!.name })),
    };
    const action = await this.prisma.staffAssistantAction.create({
      data: {
        conversationId,
        userId,
        groupId,
        kind: 'send_plan',
        payload: payload as unknown as Prisma.InputJsonValue,
      },
    });
    return {
      result: {
        actionId: action.id,
        status: 'PENDING',
        note: 'Nada foi enviado. A tela mostra um cartão e só envia quando a pessoa confirmar.',
      },
      card: { type: 'action' as const, actionId: action.id },
    };
  }

  /**
   * "Confirmar e enviar". A troca PENDING → CONFIRMED é atômica e é o token de
   * uso único: dois cliques, ou duas abas, enviam uma vez só. O envio roda com
   * a identidade de quem confirma, e o service confere papel e vínculo de novo.
   */
  async confirm(userId: string, groupId: string, actionId: string): Promise<StaffActionView> {
    const now = new Date();
    const { count } = await this.prisma.staffAssistantAction.updateMany({
      where: {
        id: actionId,
        userId,
        groupId,
        status: StaffActionStatus.PENDING,
        createdAt: { gt: new Date(now.getTime() - STAFF_ACTION_TTL_MS) },
      },
      data: { status: StaffActionStatus.CONFIRMED, decidedAt: now },
    });
    const row = await this.ownAction(userId, groupId, actionId);
    if (count === 0) {
      throw new ConflictException(
        row.status === StaffActionStatus.PENDING
          ? 'O cartão venceu. Peça de novo ao assistente.'
          : 'Esse cartão já foi decidido.',
      );
    }
    const p = row.payload as unknown as SendPlanPayload;
    try {
      await this.sends.send(userId, groupId, {
        templateId: p.templateId,
        membershipIds: p.membershipIds,
        // Flexível, junto ao plano atual: começa quando a pessoa aceitar. Data,
        // semanas e dias da semana são do "Editar", na tela de envio.
        schedule: 'FLEXIBLE',
      });
    } catch (err) {
      const message = err instanceof HttpException ? err.message : 'O envio falhou.';
      const failed = await this.prisma.staffAssistantAction.update({
        where: { id: actionId },
        data: { status: StaffActionStatus.FAILED, result: { error: message } },
      });
      return this.view(failed, now);
    }
    return this.view(row, now);
  }

  async reject(userId: string, groupId: string, actionId: string): Promise<StaffActionView> {
    const now = new Date();
    const { count } = await this.prisma.staffAssistantAction.updateMany({
      where: { id: actionId, userId, groupId, status: StaffActionStatus.PENDING },
      data: { status: StaffActionStatus.REJECTED, decidedAt: now },
    });
    const row = await this.ownAction(userId, groupId, actionId);
    if (count === 0) throw new ConflictException('Esse cartão já foi decidido.');
    return this.view(row, now);
  }

  /** As ações destes ids, só de quem olha, para hidratar os cartões da conversa. */
  async views(userId: string, ids: string[]): Promise<Map<string, StaffActionView>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.staffAssistantAction.findMany({
      where: { id: { in: ids }, userId },
    });
    const now = new Date();
    return new Map(rows.map((r) => [r.id, this.view(r, now)]));
  }

  // ---------------------------------------------------------------- apoio

  private async ownAction(userId: string, groupId: string, actionId: string) {
    const row = await this.prisma.staffAssistantAction.findFirst({
      where: { id: actionId, userId, groupId },
    });
    if (!row) throw new NotFoundException('Cartão não encontrado');
    return row;
  }

  private async ownConversation(userId: string, groupId: string, conversationId: string) {
    const c = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId, kind: 'STAFF', staffGroupId: groupId },
      select: { id: true },
    });
    if (!c) throw new NotFoundException('Conversa não encontrada');
  }

  private async roleOf(userId: string, groupId: string): Promise<GroupRole> {
    const m = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { role: true, status: true },
    });
    if (!m || m.status !== MembershipStatus.ACTIVE) throw new NotFoundException('Group not found');
    return m.role;
  }

  private view(
    r: {
      id: string;
      status: StaffActionStatus;
      payload: Prisma.JsonValue;
      result: Prisma.JsonValue;
      createdAt: Date;
      decidedAt: Date | null;
    },
    now: Date,
  ): StaffActionView {
    const p = r.payload as unknown as SendPlanPayload;
    const res = (r.result ?? {}) as { error?: string };
    return {
      id: r.id,
      kind: 'send_plan',
      status: r.status,
      plan: { id: p.templateId, title: p.planTitle, kind: p.planKind },
      recipients: p.recipients,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      error: res.error ?? null,
      expired:
        r.status === StaffActionStatus.PENDING &&
        now.getTime() - r.createdAt.getTime() >= STAFF_ACTION_TTL_MS,
    };
  }
}
