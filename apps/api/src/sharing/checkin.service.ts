import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AvatarVisibility,
  GymVisitSource,
  MembershipStatus,
  Prisma,
  type GymVisit,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { MediaService } from '../storage/media.service';
import { dateInTz, dayBoundsInTz } from '../progress/helpers/date-tz';
import { AutomationService } from './automation.service';
import { requireContentRole } from './content-roles';
import { TEAM_ROLES } from './permissions';
import {
  CHECKIN_TOKEN_TTL_SECONDS,
  newCheckinSecret,
  signCheckinToken,
  verifyCheckinToken,
} from './checkin-token';

const GROUP_NOT_FOUND = 'Group not found';
const MEMBER_NOT_FOUND = 'Membership not found';
const FORBIDDEN = 'Seu papel não cuida da recepção';
/** Uma mensagem só para QR vencido, forjado ou de outra academia. */
export const INVALID_QR = 'Este QR venceu ou não é desta academia. Leia o QR da recepção de novo.';
/** "Agora na academia" é estimado pelas visitas das últimas 2 h (Pn-20). */
export const PRESENCE_WINDOW_HOURS = 2;
const LAST_VISITS = 20;

export interface CheckinQrView {
  token: string;
  /** O que o QR leva: o link que abre o check-in na web (PWA) ou no app. */
  url: string;
  expiresAt: Date;
  ttlSeconds: number;
}

export interface CheckinResult {
  visitId: string;
  community: { id: string; name: string };
  at: Date;
  /** "18:04" no fuso da comunidade. */
  time: string;
  /** "9ª no mês": a posição desta visita no mês da comunidade. */
  nthInMonth: number;
  /** Já tinha visita hoje nesta comunidade: não conta em dobro. */
  alreadyRegistered: boolean;
  source: GymVisitSource;
}

export interface ReceptionVisit {
  visitId: string;
  membershipId: string | null;
  /** Só nome, foto e hora (Pn-20): nunca treino, corpo ou alimentação. */
  name: string;
  avatarUrl: string | null;
  at: Date;
  time: string;
  nthInMonth: number;
  source: GymVisitSource;
  /** Quem registrou à mão (primeiro nome). */
  registeredBy: string | null;
}

export interface ReceptionView {
  community: { id: string; name: string; timezone: string };
  today: number;
  month: number;
  /** Visitas no mês por membro ativo, com uma casa. Nulo sem membro. */
  perActiveMember: number | null;
  /** Estimativa: visitas das últimas 2 h. Nunca uma lista por pessoa. */
  presentEstimate: number;
  /** Visitas por hora de hoje, no fuso da comunidade (0 a 23). */
  byHour: { hour: number; count: number }[];
  /** A hora com mais visitas hoje; nula sem visita. */
  peakHour: number | null;
  last: ReceptionVisit[];
}

export interface MyVisitView {
  id: string;
  community: { id: string; name: string };
  at: Date;
  date: string;
  time: string;
  source: GymVisitSource;
}

/**
 * Visitas à academia (#390, Al-S5 e Pn-20).
 *
 * O QR da recepção é um JWT de 30 s assinado com o segredo da comunidade
 * (`checkin-token.ts`). Quem lê precisa ser membro ativo **desta** comunidade;
 * a visita é uma por dia (no fuso da comunidade), e ler de novo devolve a do
 * dia. A recepção (`checkin.manage`) vê só nome, foto (se a pessoa mostra a
 * foto à comunidade) e hora.
 *
 * A visita é registro da academia (ADR 052): aparece para a equipe sem
 * depender do compartilhamento, e o aluno é avisado disso na leitura.
 */
@Injectable()
export class CheckinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly config: ConfigService,
    // Opcional: o check-in não depende das automações (#409) para funcionar.
    @Optional() private readonly automations?: AutomationService,
  ) {}

  async qr(actorId: string, groupId: string, now = new Date()): Promise<CheckinQrView> {
    await requireContentRole(this.prisma, actorId, groupId, 'checkin.manage', FORBIDDEN);
    const secret = await this.secretFor(groupId);
    const { token, expiresAt } = await signCheckinToken(secret, groupId, now);
    return {
      token,
      url: `${this.webOrigin()}/checkin/${groupId}?t=${encodeURIComponent(token)}`,
      expiresAt,
      ttlSeconds: CHECKIN_TOKEN_TTL_SECONDS,
    };
  }

  /** A leitura do QR pelo aluno. */
  async checkin(
    userId: string,
    groupId: string,
    token: string,
    now = new Date(),
  ): Promise<CheckinResult> {
    const m = await this.prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: {
        id: true,
        status: true,
        group: {
          select: {
            id: true,
            name: true,
            timezone: true,
            checkinKey: { select: { secret: true } },
          },
        },
      },
    });
    // Quem não é membro ativo não descobre se a comunidade existe.
    if (!m || m.status !== MembershipStatus.ACTIVE) throw new NotFoundException(GROUP_NOT_FOUND);
    const secret = m.group.checkinKey?.secret;
    if (!secret || !(await verifyCheckinToken(secret, groupId, token, now))) {
      throw new BadRequestException(INVALID_QR);
    }
    const result = await this.register(m.group, userId, GymVisitSource.QR, null, now);
    // "Entrou pelo QR da recepção" (#409): as automações rodam já, sem esperar a
    // passada do motor. Não espera nem falha o check-in.
    if (!result.alreadyRegistered && this.automations) {
      void this.automations.emit({
        trigger: 'RECEPTION_CHECKIN',
        groupId,
        membershipId: m.id,
        ref: { visitId: result.visitId },
        now,
      });
    }
    return result;
  }

  /** "Registrar" à mão na recepção (Pn-20), para quem está dentro da comunidade. */
  async manual(
    actorId: string,
    groupId: string,
    membershipId: string,
    now = new Date(),
  ): Promise<CheckinResult> {
    await requireContentRole(this.prisma, actorId, groupId, 'checkin.manage', FORBIDDEN);
    // O id do corpo é amarrado à comunidade da URL.
    const m = await this.prisma.groupMembership.findFirst({
      where: { id: membershipId, groupId, status: MembershipStatus.ACTIVE },
      select: {
        userId: true,
        group: { select: { id: true, name: true, timezone: true } },
      },
    });
    if (!m) throw new NotFoundException(MEMBER_NOT_FOUND);
    return this.register(m.group, m.userId, GymVisitSource.MANUAL, actorId, now);
  }

  async reception(actorId: string, groupId: string, now = new Date()): Promise<ReceptionView> {
    const role = await requireContentRole(
      this.prisma,
      actorId,
      groupId,
      'checkin.manage',
      FORBIDDEN,
    );
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, name: true, timezone: true },
    });
    if (!group) throw new NotFoundException(GROUP_NOT_FOUND);
    const tz = group.timezone;
    const today = dateInTz(now, tz);
    const monthStart = `${today.slice(0, 7)}-01`;
    const { start: dayStart } = dayBoundsInTz(today, tz);
    const [todayRows, month, activeMembers, present, last] = await Promise.all([
      this.prisma.gymVisit.findMany({
        where: { groupId, localDate: today },
        select: { at: true },
      }),
      this.prisma.gymVisit.count({
        where: { groupId, localDate: { gte: monthStart, lte: today } },
      }),
      this.prisma.groupMembership.count({ where: { groupId, status: MembershipStatus.ACTIVE } }),
      this.prisma.gymVisit.count({
        where: {
          groupId,
          at: { gt: new Date(now.getTime() - PRESENCE_WINDOW_HOURS * 3_600_000), lte: now },
        },
      }),
      this.prisma.gymVisit.findMany({
        where: { groupId, at: { gte: dayStart } },
        orderBy: { at: 'desc' },
        take: LAST_VISITS,
        include: {
          user: {
            select: { name: true, avatarVisibility: true, avatarFile: true },
          },
          registeredBy: { select: { name: true } },
        },
      }),
    ]);
    const byHourMap = new Map<number, number>();
    for (const v of todayRows) {
      const h = hourInTz(v.at, tz);
      byHourMap.set(h, (byHourMap.get(h) ?? 0) + 1);
    }
    const byHour = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      count: byHourMap.get(hour) ?? 0,
    }));
    const peak = byHour.reduce<{ hour: number; count: number } | null>(
      (a, b) => (b.count > 0 && (!a || b.count > a.count) ? b : a),
      null,
    );
    const memberships = await this.prisma.groupMembership.findMany({
      where: { groupId, userId: { in: last.map((v) => v.userId) } },
      select: { id: true, userId: true },
    });
    const mOf = new Map(memberships.map((x) => [x.userId, x.id]));
    const nth = await this.nthMap(groupId, last, monthStart);
    const verFoto = TEAM_ROLES.includes(role);
    const lastViews: ReceptionVisit[] = [];
    for (const v of last) {
      const foto =
        verFoto || v.user.avatarVisibility === AvatarVisibility.COMMUNITIES
          ? await this.media.viewOrNull(v.user.avatarFile)
          : null;
      lastViews.push({
        visitId: v.id,
        membershipId: mOf.get(v.userId) ?? null,
        name: v.user.name,
        avatarUrl: foto?.url ?? null,
        at: v.at,
        time: clockInTz(v.at, tz),
        nthInMonth: nth.get(v.id) ?? 1,
        source: v.source,
        registeredBy: v.registeredBy?.name.trim().split(/\s+/)[0] ?? null,
      });
    }
    return {
      community: group,
      today: todayRows.length,
      month,
      perActiveMember: activeMembers > 0 ? Math.round((month / activeMembers) * 10) / 10 : null,
      presentEstimate: present,
      byHour,
      peakHour: peak?.hour ?? null,
      last: lastViews,
    };
  }

  /** As visitas da própria pessoa, mais novas primeiro (export, MCP, Sua semana). */
  async mine(userId: string, opts: { from?: Date; limit?: number } = {}): Promise<MyVisitView[]> {
    const rows = await this.prisma.gymVisit.findMany({
      where: { userId, ...(opts.from ? { at: { gte: opts.from } } : {}) },
      orderBy: { at: 'desc' },
      take: Math.min(opts.limit ?? 50, 200),
      include: { group: { select: { id: true, name: true, timezone: true } } },
    });
    return rows.map((v) => ({
      id: v.id,
      community: { id: v.group.id, name: v.group.name },
      at: v.at,
      date: v.localDate,
      time: clockInTz(v.at, v.group.timezone),
      source: v.source,
    }));
  }

  // ------------------------------------------------------------------ apoio

  private async register(
    group: { id: string; name: string; timezone: string },
    userId: string,
    source: GymVisitSource,
    registeredById: string | null,
    now: Date,
  ): Promise<CheckinResult> {
    const localDate = dateInTz(now, group.timezone);
    let visit: GymVisit;
    let alreadyRegistered = false;
    try {
      visit = await this.prisma.gymVisit.create({
        data: { groupId: group.id, userId, at: now, localDate, source, registeredById },
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') throw err;
      visit = await this.prisma.gymVisit.findUniqueOrThrow({
        where: { groupId_userId_localDate: { groupId: group.id, userId, localDate } },
      });
      alreadyRegistered = true;
    }
    const nthInMonth = await this.prisma.gymVisit.count({
      where: {
        groupId: group.id,
        userId,
        localDate: { gte: `${localDate.slice(0, 7)}-01`, lte: localDate },
      },
    });
    return {
      visitId: visit.id,
      community: { id: group.id, name: group.name },
      at: visit.at,
      time: clockInTz(visit.at, group.timezone),
      nthInMonth,
      alreadyRegistered,
      source: visit.source,
    };
  }

  /** A posição de cada visita no mês de quem visitou. */
  private async nthMap(
    groupId: string,
    visits: { id: string; userId: string; localDate: string }[],
    monthStart: string,
  ): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (visits.length === 0) return out;
    const rows = await this.prisma.gymVisit.findMany({
      where: {
        groupId,
        userId: { in: [...new Set(visits.map((v) => v.userId))] },
        localDate: { gte: monthStart },
      },
      select: { id: true, userId: true, localDate: true },
      orderBy: { localDate: 'asc' },
    });
    const count = new Map<string, number>();
    for (const r of rows) {
      const n = (count.get(r.userId) ?? 0) + 1;
      count.set(r.userId, n);
      out.set(r.id, n);
    }
    return out;
  }

  /** O segredo da comunidade, criado na primeira vez (duas abas ao mesmo tempo: vale o primeiro). */
  private async secretFor(groupId: string): Promise<string> {
    const atual = await this.prisma.groupCheckinKey.findUnique({ where: { groupId } });
    if (atual) return atual.secret;
    await this.prisma.groupCheckinKey.createMany({
      data: [{ groupId, secret: newCheckinSecret() }],
      skipDuplicates: true,
    });
    const key = await this.prisma.groupCheckinKey.findUniqueOrThrow({ where: { groupId } });
    return key.secret;
  }

  private webOrigin(): string {
    return (this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3030').replace(/\/+$/, '');
  }
}

export function clockInTz(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(at);
}

export function hourInTz(at: Date, timezone: string): number {
  return Number(clockInTz(at, timezone).slice(0, 2)) % 24;
}
