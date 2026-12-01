import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AgendaStatus, AvatarVisibility, MembershipStatus, Prisma } from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import { localClock } from '../../notifications/reminders/reminder-rules';
import { addDaysIso } from '../../progress/helpers/date-tz';
import { MediaService } from '../../storage/media.service';
import {
  WORKOUT_FINISHED_HOOKS,
  runWorkoutFinishedHooks,
  type WorkoutFinishedHook,
} from '../../workout/workout-finished.hook';
import { blockedUserIds } from '../block.service';
import { COMMUNITY_NAME_USER_SELECT, communityName } from '../display-name';
import { STAFF_ROLES } from '../permissions';
import {
  REGISTER_WINDOW_MS,
  REMINDER_LEAD_MS,
  goingView,
  parseOccurrenceKey,
  type OccurrenceRef,
} from './agenda-rules';
import {
  interestCounts,
  loadOccurrence,
  loadOccurrences,
  requireAgendaMember,
  resolveRange,
  eventOccurrence,
  classOccurrence,
  type AgendaMember,
  type Occurrence,
} from './agenda-store';
import type {
  AgendaPreferencesView,
  AgendaView,
  GoingView,
  InterestResult,
  OccurrenceDetail,
  OccurrenceView,
  RegisterSessionResult,
  TodayAgendaItem,
} from './agenda.types';

/** "Próximos eventos" da Cm-23. */
const UPCOMING_EVENTS = 5;

/** "Ana Prado" → "AP": o avatar sem foto, sem mandar o nome. */
function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

/** A chave da URL, ou 400. */
export function refOf(key: string): OccurrenceRef {
  const ref = parseOccurrenceKey(key);
  if (!ref) throw new BadRequestException('Ocorrência inválida');
  return ref;
}

function preferencesOf(m: AgendaMember): AgendaPreferencesView {
  return { showPhoto: m.showPhoto, remind1h: m.remind1h, sheetSeen: m.sheetSeenAt !== null };
}

/**
 * A agenda da comunidade para o membro (#397, Cm-23 e Cm-24, ADR 042): ver no
 * fuso da comunidade, marcar e desmarcar "Vou" (interesse, nunca reserva),
 * as preferências do "Vou" e "Registrar a aula" como treino da própria pessoa.
 *
 * Tudo amarrado ao `groupId` da URL e à associação ativa de quem chama: a
 * chave de uma ocorrência de outra comunidade é 404 aqui. "N vão" é calculado
 * aqui, nunca no cliente: abaixo de 5 a resposta não traz número nem foto.
 */
@Injectable()
export class CommunityAgendaService {
  private readonly logger = new Logger(CommunityAgendaService.name);
  /** O relógio da agenda. Os testes fixam a hora. */
  clock: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    @Optional()
    @Inject(WORKOUT_FINISHED_HOOKS)
    private readonly finishedHooks: WorkoutFinishedHook[] = [],
  ) {}

  async list(
    userId: string,
    groupId: string,
    q: { from?: string; to?: string; modality?: string },
  ): Promise<AgendaView> {
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    const now = this.clock();
    const { from, to } = resolveRange(q, me.group.timezone, now);
    const { occurrences } = await loadOccurrences(this.prisma, me.group, from, to, {
      includeDrafts: false,
    });
    const modality = q.modality?.trim().toLowerCase();
    const filtradas = modality
      ? occurrences.filter((o) => (o.modality ?? '').toLowerCase() === modality)
      : occurrences;
    const proximos = await this.prisma.groupEvent.findMany({
      where: { groupId, status: AgendaStatus.PUBLISHED, startsAt: { gte: now } },
      orderBy: { startsAt: 'asc' },
      take: UPCOMING_EVENTS,
    });
    const upcoming = proximos.map((e) => eventOccurrence(e, me.group.timezone));
    const [views, modalities, hasAgenda] = await Promise.all([
      this.views(me, [...filtradas, ...upcoming]),
      this.modalities(groupId),
      this.hasAgenda(groupId),
    ]);
    return {
      groupId,
      timezone: me.group.timezone,
      from,
      to,
      hasAgenda,
      modalities,
      occurrences: views.slice(0, filtradas.length),
      upcomingEvents: views.slice(filtradas.length),
      preferences: preferencesOf(me),
    };
  }

  async detail(userId: string, groupId: string, key: string): Promise<OccurrenceDetail> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    const o = await this.findOrThrow(me, ref);
    const [view] = await this.views(me, [o]);
    const cover = o.coverFileId
      ? await this.media.viewOrNull(
          await this.prisma.mediaFile.findUnique({ where: { id: o.coverFileId } }),
        )
      : null;
    return {
      ...view!,
      groupId,
      groupName: me.group.name,
      timezone: me.group.timezone,
      description: o.description,
      onlineUrl: o.online ? o.onlineUrl : null,
      coverUrl: cover?.url ?? null,
      preferences: preferencesOf(me),
    };
  }

  /**
   * "Vou": liga a ocorrência para quem chama. Idempotente. A primeira vez na
   * comunidade devolve `showSheet` (Cm-24b) e já marca a folha como vista.
   * Cancelada ou já encerrada não aceita "Vou" (409).
   */
  async setInterest(userId: string, groupId: string, key: string): Promise<InterestResult> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    const o = await this.findOrThrow(me, ref);
    const now = this.clock();
    if (o.canceled) throw new ConflictException('Esta aula foi cancelada');
    if (o.endsAt <= now) throw new ConflictException('Esta aula já terminou');
    // Dentro da hora do lembrete, ele não sai mais: avisaria atrasado (ou em
    // dobro, para quem desmarcou e marcou de novo depois do aviso).
    const remindedAt = o.startsAt.getTime() - REMINDER_LEAD_MS <= now.getTime() ? now : null;
    await this.prisma.agendaInterest.createMany({
      data: [
        {
          membershipId: me.membershipId,
          classId: ref.kind === 'class' ? ref.classId : null,
          eventId: ref.kind === 'event' ? ref.eventId : null,
          occurrenceDate: o.date,
          occurrenceKey: o.key,
          remindedAt,
        },
      ],
      skipDuplicates: true,
    });
    // A folha abre uma vez: quem trocar o `null` é quem a mostra.
    const primeira = await this.prisma.groupMembership.updateMany({
      where: { id: me.membershipId, agendaSheetSeenAt: null },
      data: { agendaSheetSeenAt: now },
    });
    const [view] = await this.views(me, [o]);
    return {
      interested: true,
      showSheet: primeira.count === 1,
      going: view!.going,
      preferences: { ...preferencesOf(me), sheetSeen: true },
    };
  }

  /** Desmarca. Idempotente; vale também para ocorrência cancelada ou passada. */
  async clearInterest(userId: string, groupId: string, key: string): Promise<InterestResult> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    const o = await this.findOrThrow(me, ref);
    await this.prisma.agendaInterest.deleteMany({
      where: { membershipId: me.membershipId, occurrenceKey: o.key },
    });
    const [view] = await this.views(me, [o]);
    return {
      interested: false,
      showSheet: false,
      going: view!.going,
      preferences: preferencesOf(me),
    };
  }

  /** "Mostrar minha foto" e "Lembrar 1 h antes": valem para os próximos "Vou" desta comunidade. */
  async preferences(userId: string, groupId: string): Promise<AgendaPreferencesView> {
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    return preferencesOf(me);
  }

  async setPreferences(
    userId: string,
    groupId: string,
    input: { showPhoto?: boolean; remind1h?: boolean },
  ): Promise<AgendaPreferencesView> {
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    const m = await this.prisma.groupMembership.update({
      where: { id: me.membershipId },
      data: {
        ...(input.showPhoto !== undefined ? { agendaShowPhoto: input.showPhoto } : {}),
        ...(input.remind1h !== undefined ? { agendaRemind1h: input.remind1h } : {}),
        agendaSheetSeenAt: me.sheetSeenAt ?? this.clock(),
      },
      select: { agendaShowPhoto: true, agendaRemind1h: true },
    });
    return { showPhoto: m.agendaShowPhoto, remind1h: m.agendaRemind1h, sheetSeen: true };
  }

  /**
   * "Registrar a aula" (Cm-24e): vira um treino da pessoa, com o nome e a
   * duração da aula, sem séries. Só depois do fim e até 7 dias depois; uma vez
   * por ocorrência (o índice único `userId`+`agendaRef` segura a corrida).
   * Quem não marcou "Vou" também pode: é autodeclaração, e só mexe no próprio
   * treino (decisão da issue).
   */
  async registerSession(
    userId: string,
    groupId: string,
    key: string,
  ): Promise<RegisterSessionResult> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, userId, groupId, 'agenda.read');
    const o = await this.findOrThrow(me, ref);
    const base = { title: o.title, durationMin: o.durationMin };
    const ja = await this.prisma.workoutSession.findUnique({
      where: { userId_agendaRef: { userId, agendaRef: o.key } },
      select: { id: true },
    });
    if (ja) return { sessionId: ja.id, alreadyRegistered: true, ...base };
    const now = this.clock();
    if (o.canceled) throw new ConflictException('Esta aula foi cancelada');
    if (o.endsAt > now) throw new ConflictException('Dá para registrar depois que a aula terminar');
    if (now.getTime() - o.endsAt.getTime() > REGISTER_WINDOW_MS) {
      throw new ConflictException('Esta aula foi há mais de 7 dias: registre o treino à mão');
    }
    try {
      const s = await this.prisma.workoutSession.create({
        data: {
          userId,
          planName: o.title,
          fromPlan: false,
          startedAt: o.startsAt,
          completedAt: o.endsAt,
          serverCompletedAt: now,
          groupClass: true,
          agendaRef: o.key,
        },
        select: { id: true },
      });
      await runWorkoutFinishedHooks(this.finishedHooks, userId, this.logger);
      return { sessionId: s.id, alreadyRegistered: false, ...base };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const outra = await this.prisma.workoutSession.findUniqueOrThrow({
          where: { userId_agendaRef: { userId, agendaRef: o.key } },
          select: { id: true },
        });
        return { sessionId: outra.id, alreadyRegistered: true, ...base };
      }
      throw err;
    }
  }

  /**
   * O cartão do Hoje (Al-H1b): as aulas e eventos de hoje (no fuso de cada
   * comunidade) em que a pessoa marcou "Vou", mais os de ontem ainda sem
   * registro. A comunidade de demonstração fica de fora (#412).
   */
  async today(userId: string): Promise<TodayAgendaItem[]> {
    const now = this.clock();
    const hoje = now.toISOString().slice(0, 10);
    const interesses = await this.prisma.agendaInterest.findMany({
      where: {
        occurrenceDate: { gte: addDaysIso(hoje, -2), lte: addDaysIso(hoje, 1) },
        membership: { userId, status: MembershipStatus.ACTIVE, group: { isDemo: false } },
      },
      include: {
        membership: {
          select: {
            id: true,
            role: true,
            agendaShowPhoto: true,
            agendaRemind1h: true,
            agendaSheetSeenAt: true,
            group: { select: { id: true, name: true, timezone: true, isDemo: true } },
          },
        },
        groupClass: { include: { exceptions: true } },
        event: true,
      },
    });
    const itens: { me: AgendaMember; o: Occurrence }[] = [];
    for (const i of interesses) {
      const g = i.membership.group;
      const o = i.groupClass
        ? i.groupClass.status === AgendaStatus.DRAFT
          ? null
          : classOccurrence(i.groupClass, i.occurrenceDate, g.timezone)
        : i.event && i.event.status !== AgendaStatus.DRAFT
          ? eventOccurrence(i.event, g.timezone)
          : null;
      if (!o || o.canceled) continue;
      const hojeLa = localClock(now, g.timezone).date;
      const ontemLa = addDaysIso(hojeLa, -1);
      if (o.date !== hojeLa && o.date !== ontemLa) continue;
      const me: AgendaMember = {
        membershipId: i.membership.id,
        userId,
        role: i.membership.role,
        showPhoto: i.membership.agendaShowPhoto,
        remind1h: i.membership.agendaRemind1h,
        sheetSeenAt: i.membership.agendaSheetSeenAt,
        group: g,
      };
      itens.push({ me, o });
    }
    const out: TodayAgendaItem[] = [];
    for (const { me, o } of itens.sort((a, b) => a.o.startsAt.getTime() - b.o.startsAt.getTime())) {
      const [view] = await this.views(me, [o]);
      const state: TodayAgendaItem['state'] = view!.registeredSessionId
        ? 'registered'
        : now < o.startsAt
          ? 'soon'
          : now < o.endsAt
            ? 'live'
            : 'to_register';
      // Ontem só aparece para registrar.
      if (o.date !== localClock(now, me.group.timezone).date && state !== 'to_register') continue;
      out.push({
        groupId: me.group.id,
        groupName: me.group.name,
        timezone: me.group.timezone,
        state,
        occurrence: view!,
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- leitura

  private async findOrThrow(me: AgendaMember, ref: OccurrenceRef): Promise<Occurrence> {
    const o = await loadOccurrence(this.prisma, me.group, ref, { includeDrafts: false });
    if (!o) throw new NotFoundException('Aula ou evento não encontrado');
    return o;
  }

  private async hasAgenda(groupId: string): Promise<boolean> {
    const [c, e] = await Promise.all([
      this.prisma.groupClass.count({ where: { groupId, status: AgendaStatus.PUBLISHED } }),
      this.prisma.groupEvent.count({ where: { groupId, status: AgendaStatus.PUBLISHED } }),
    ]);
    return c + e > 0;
  }

  private async modalities(groupId: string): Promise<string[]> {
    const [c, e] = await Promise.all([
      this.prisma.groupClass.findMany({
        where: { groupId, status: AgendaStatus.PUBLISHED },
        select: { modality: true },
        distinct: ['modality'],
      }),
      this.prisma.groupEvent.findMany({
        where: { groupId, status: AgendaStatus.PUBLISHED, modality: { not: null } },
        select: { modality: true },
        distinct: ['modality'],
      }),
    ]);
    const todas = new Map<string, string>();
    for (const m of [...c, ...e]) {
      if (m.modality && !todas.has(m.modality.toLowerCase()))
        todas.set(m.modality.toLowerCase(), m.modality);
    }
    return [...todas.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  /** As ocorrências como o membro vê: o "Vou" dele, o "N vão" e o treino registrado. */
  private async views(me: AgendaMember, list: readonly Occurrence[]): Promise<OccurrenceView[]> {
    const keys = [...new Set(list.map((o) => o.key))];
    const [counts, meus, sessoes] = await Promise.all([
      interestCounts(this.prisma, me.group.id, keys),
      this.prisma.agendaInterest.findMany({
        where: { membershipId: me.membershipId, occurrenceKey: { in: keys } },
        select: { occurrenceKey: true },
      }),
      this.prisma.workoutSession.findMany({
        where: { userId: me.userId, agendaRef: { in: keys } },
        select: { id: true, agendaRef: true },
      }),
    ]);
    const marcadas = new Set(meus.map((i) => i.occurrenceKey));
    const treinos = new Map(sessoes.map((s) => [s.agendaRef!, s.id]));
    const fotos = await this.photos(
      me,
      keys.filter((k) => (counts.get(k) ?? 0) >= 5),
    );
    return list.map((o) => ({
      id: o.key,
      kind: o.kind,
      sourceId: o.sourceId,
      title: o.title,
      modality: o.modality,
      date: o.date,
      startMinute: o.startMinute,
      startsAt: o.startsAt.toISOString(),
      endsAt: o.endsAt.toISOString(),
      durationMin: o.durationMin,
      hostName: o.hostName,
      room: o.room,
      location: o.location,
      online: o.online,
      bookingUrl: o.bookingUrl,
      canceled: o.canceled,
      canceledReason: o.canceledReason,
      rescheduledTo: o.rescheduledTo?.toISOString() ?? null,
      edited: o.edited,
      interested: marcadas.has(o.key),
      going: goingView(counts.get(o.key) ?? 0, fotos.get(o.key) ?? []) as GoingView,
      registeredSessionId: treinos.get(o.key) ?? null,
    }));
  }

  /**
   * As fotos de quem ligou "Mostrar minha foto", só nas ocorrências com 5 ou
   * mais, e só para membro: a equipe vê só a contagem (PERMISSIONS.md, ADR
   * 042). Nunca o nome: a prancha mostra as iniciais. A foto segue a
   * visibilidade do perfil (`avatarVisibility`) e o bloqueio nos dois sentidos.
   */
  private async photos(
    me: AgendaMember,
    keys: readonly string[],
  ): Promise<Map<string, GoingView['avatars']>> {
    if (keys.length === 0 || STAFF_ROLES.includes(me.role)) return new Map();
    const bloqueados = new Set(await blockedUserIds(this.prisma, me.userId));
    const rows = await this.prisma.agendaInterest.findMany({
      where: {
        occurrenceKey: { in: [...keys] },
        membership: {
          groupId: me.group.id,
          status: MembershipStatus.ACTIVE,
          agendaShowPhoto: true,
        },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        occurrenceKey: true,
        membership: {
          select: {
            userId: true,
            displayName: true,
            user: {
              select: { ...COMMUNITY_NAME_USER_SELECT, avatarVisibility: true, avatarFile: true },
            },
          },
        },
      },
    });
    const out = new Map<string, GoingView['avatars']>();
    for (const r of rows) {
      const m = r.membership;
      if (bloqueados.has(m.userId)) continue;
      const podeVer =
        m.user.avatarVisibility === AvatarVisibility.COMMUNITIES || m.userId === me.userId;
      const foto = podeVer ? await this.media.viewOrNull(m.user.avatarFile) : null;
      const lista = out.get(r.occurrenceKey) ?? [];
      lista.push({ initials: initialsOf(communityName(m)), avatarUrl: foto?.url ?? null });
      out.set(r.occurrenceKey, lista);
    }
    return out;
  }
}
