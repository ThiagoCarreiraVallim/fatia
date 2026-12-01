import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  ChallengeKind,
  GroupVisibility,
  JoinPolicy,
  JoinVia,
  MembershipStatus,
  type ChallengeMetric,
  type GroupKind,
  type GroupRole,
  type PlanTemplateKind,
  type ShareScope,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { MIN_CELL } from '../insights/aggregation.service';
import { groupProOffer } from '../sharing/entry-code';
import { inviteStatus } from '../sharing/invite-state';
import { hashInviteToken } from '../sharing/invite.service';
import { can, TEAM_ROLES } from '../sharing/permissions';
import { MediaService } from '../storage/media.service';
import { VisitDedupe } from './visit-dedupe';

/** A mesma frase para slug que não existe, comunidade privada e demo: nada vaza. */
export const PUBLIC_NOT_FOUND = 'Comunidade não encontrada';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;
const FEATURED_PLANS = 3;
/** O formato do token do link (`randomBytes(32)` em base64url); o resto nem vai ao banco. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export interface PublicCommunity {
  slug: string;
  name: string;
  description: string | null;
  kind: GroupKind | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  brandColor: string | null;
  /** O botão da página: aberta entra na hora, aprovação pede, convite não abre. */
  entry: 'open' | 'approval' | 'invite';
  /** `null` abaixo de MIN_CELL: a página diz "nova". */
  members: number | null;
  plansCount: number;
  challengesActive: number;
  /** A academia paga o PRO (assentos valendo). */
  proPaid: boolean;
  plans: { title: string; kind: PlanTemplateKind; level: string | null }[];
  /** Só título, métrica de constância e datas: nunca participantes, ranking ou foto. */
  challenge: { title: string; metric: ChallengeMetric; startsAt: Date; endsAt: Date } | null;
  /** Só quem da equipe ligou "aparecer na página" (`publicProfile`). */
  team: { name: string; role: GroupRole }[];
  requiredScopes: ShareScope[];
}

export type ChecklistKey = 'cover' | 'description' | 'public' | 'entry' | 'content';

export interface StaffPageView {
  groupId: string;
  visits30d: number;
  joins30d: number;
  checklist: { key: ChecklistKey; done: boolean }[];
  publicProfile: boolean;
  canEdit: boolean;
}

export type InviteLinkState = 'valid' | 'invalid' | 'expired' | 'revoked' | 'used';

function utcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Página pública da comunidade (`fat.ia.br/<slug>`) e estado do link de
 * convite (#416). Tudo aqui é lido sem login, menos a faixa da equipe, e o
 * isolamento é só na aplicação (ADR 010): cada leitura escolhe os campos.
 */
@Injectable()
export class CommunityPageService {
  private readonly dedupe = new VisitDedupe();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly media?: MediaService,
  ) {}

  async findPublic(slug: string): Promise<PublicCommunity> {
    const g = await this.prisma.group.findUnique({
      where: { slug: slug.toLowerCase() },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        kind: true,
        brandColor: true,
        visibility: true,
        joinPolicy: true,
        isDemo: true,
        requiredSharingScopes: true,
        avatarFile: true,
        coverFile: true,
      },
    });
    if (!g || g.isDemo || g.visibility !== GroupVisibility.PUBLIC) {
      throw new NotFoundException(PUBLIC_NOT_FOUND);
    }
    const now = new Date();
    const published = { groupId: g.id, publishedAt: { not: null }, draft: false };
    const running = {
      groupId: g.id,
      kind: { not: ChallengeKind.PHOTO },
      startsAt: { lte: now },
      endsAt: { gt: now },
      endedEarlyAt: null,
    };
    const [members, plansCount, plans, challengesActive, challenge, team, pro] = await Promise.all([
      this.prisma.groupMembership.count({
        where: { groupId: g.id, status: MembershipStatus.ACTIVE },
      }),
      this.prisma.groupPlanTemplate.count({ where: published }),
      this.prisma.groupPlanTemplate.findMany({
        where: published,
        orderBy: { publishedAt: 'desc' },
        take: FEATURED_PLANS,
        select: { title: true, kind: true, level: true },
      }),
      this.prisma.groupChallenge.count({ where: running }),
      this.prisma.groupChallenge.findFirst({
        where: running,
        orderBy: { startsAt: 'desc' },
        select: { title: true, metric: true, startsAt: true, endsAt: true },
      }),
      this.prisma.groupMembership.findMany({
        where: {
          groupId: g.id,
          status: MembershipStatus.ACTIVE,
          role: { in: [...TEAM_ROLES] },
          publicProfile: true,
        },
        orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
        select: { role: true, displayName: true, user: { select: { name: true } } },
      }),
      groupProOffer(this.prisma, g.id, now),
    ]);
    const [avatar, cover] = this.media
      ? await Promise.all([this.media.viewOrNull(g.avatarFile), this.media.viewOrNull(g.coverFile)])
      : [null, null];
    return {
      slug: g.slug,
      name: g.name,
      description: g.description,
      kind: g.kind,
      avatarUrl: avatar?.url ?? null,
      coverUrl: cover?.url ?? null,
      brandColor: g.brandColor,
      entry:
        g.joinPolicy === JoinPolicy.OPEN
          ? 'open'
          : g.joinPolicy === JoinPolicy.APPROVAL
            ? 'approval'
            : 'invite',
      members: members >= MIN_CELL ? members : null,
      plansCount,
      challengesActive,
      proPaid: pro !== null,
      plans,
      challenge,
      team: team.map((m) => ({ name: m.displayName ?? m.user.name ?? 'Equipe', role: m.role })),
      requiredScopes: g.requiredSharingScopes,
    };
  }

  /**
   * Uma visita à página, somada no dia. O visitante não é guardado: o corte da
   * repetição é um hash em memória (IP, slug e dia), que some no dia
   * seguinte. Slug privado ou inexistente não conta e responde igual.
   */
  // O User-Agent fica fora da chave (revisão #508): trocá-lo contava de novo.
  async recordVisit(slug: string, ip: string, _userAgent?: string): Promise<void> {
    const now = new Date();
    if (!this.dedupe.firstToday(now, ip, slug.toLowerCase())) return;
    const g = await this.prisma.group.findUnique({
      where: { slug: slug.toLowerCase() },
      select: { id: true, visibility: true, isDemo: true },
    });
    if (!g || g.isDemo || g.visibility !== GroupVisibility.PUBLIC) return;
    const day = utcDay(now);
    await this.prisma.groupPageVisitDay.upsert({
      where: { groupId_day: { groupId: g.id, day } },
      create: { groupId: g.id, day, count: 1 },
      update: { count: { increment: 1 } },
    });
  }

  /**
   * A faixa "Só a equipe vê" (Si-01). Quem não é da equipe recebe 404, igual a
   * slug que não existe: a web só esconde a faixa.
   */
  async staffView(userId: string, slug: string): Promise<StaffPageView> {
    const g = await this.prisma.group.findUnique({
      where: { slug: slug.toLowerCase() },
      select: {
        id: true,
        isDemo: true,
        coverFileId: true,
        description: true,
        visibility: true,
        joinPolicy: true,
      },
    });
    if (!g || g.isDemo) throw new NotFoundException(PUBLIC_NOT_FOUND);
    const me = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId: g.id, userId } },
      select: { role: true, status: true, publicProfile: true },
    });
    if (!me || me.status !== MembershipStatus.ACTIVE || !can(me.role, 'panel.overview')) {
      throw new NotFoundException(PUBLIC_NOT_FOUND);
    }
    const now = new Date();
    const since = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);
    const [visits, joins30d, plans, challenges] = await Promise.all([
      this.prisma.groupPageVisitDay.aggregate({
        where: {
          groupId: g.id,
          day: { gte: utcDay(new Date(now.getTime() - (WINDOW_DAYS - 1) * DAY_MS)) },
        },
        _sum: { count: true },
      }),
      this.prisma.groupMembership.count({
        where: { groupId: g.id, joinVia: JoinVia.PAGE, joinedAt: { gte: since } },
      }),
      this.prisma.groupPlanTemplate.count({
        where: { groupId: g.id, publishedAt: { not: null }, draft: false },
      }),
      this.prisma.groupChallenge.count({ where: { groupId: g.id, endsAt: { gt: now } } }),
    ]);
    return {
      groupId: g.id,
      visits30d: visits._sum.count ?? 0,
      joins30d,
      checklist: [
        { key: 'cover', done: g.coverFileId !== null },
        { key: 'description', done: !!g.description?.trim() },
        { key: 'public', done: g.visibility === GroupVisibility.PUBLIC },
        { key: 'entry', done: g.joinPolicy !== JoinPolicy.INVITE_ONLY },
        { key: 'content', done: plans + challenges > 0 },
      ],
      publicProfile: me.publicProfile,
      canEdit: can(me.role, 'group.update'),
    };
  }

  /** "Aparecer na página": cada pessoa da equipe decide por si (consentimento). */
  async setPublicProfile(
    userId: string,
    groupId: string,
    on: boolean,
  ): Promise<{ publicProfile: boolean }> {
    const me = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { id: true, role: true, status: true },
    });
    if (!me || me.status !== MembershipStatus.ACTIVE) throw new NotFoundException(PUBLIC_NOT_FOUND);
    if (!TEAM_ROLES.includes(me.role)) {
      throw new ForbiddenException('Só a equipe aparece na página da comunidade');
    }
    const m = await this.prisma.groupMembership.update({
      where: { id: me.id },
      data: { publicProfile: on },
      select: { publicProfile: true },
    });
    return m;
  }

  /**
   * O estado do link `/c/<token>` (Si-02). Fora o válido, só o motivo e, se a
   * comunidade for pública, o nome e o slug da página dela, que já são públicos. Token
   * desconhecido, demo ou recusado: `invalid`, sem nada.
   */
  async inviteState(token: string): Promise<{
    state: InviteLinkState;
    publicSlug: string | null;
    publicName: string | null;
  }> {
    const invalid = { state: 'invalid' as const, publicSlug: null, publicName: null };
    if (!TOKEN.test(token)) return invalid;
    const i = await this.prisma.groupInvite.findUnique({
      where: { tokenHash: hashInviteToken(token) },
      include: { group: { select: { slug: true, name: true, visibility: true, isDemo: true } } },
    });
    if (!i || i.group.isDemo) return invalid;
    const status = inviteStatus(i);
    if (status === 'declined') return invalid;
    // Nome e slug só da comunidade pública: já estão na página dela (Si-02 mostra o nome).
    const pub = i.group.visibility === GroupVisibility.PUBLIC;
    return {
      state: status === 'active' ? 'valid' : status,
      publicSlug: pub ? i.group.slug : null,
      publicName: pub ? i.group.name : null,
    };
  }
}
