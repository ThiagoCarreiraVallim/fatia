import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AgendaStatus,
  MembershipStatus,
  type GroupAgendaException,
  type GroupClass,
  type GroupEvent,
  type GroupRole,
  type Prisma,
} from '@fatia/db';
import type { PrismaService } from '../../common/prisma.service';
import { addDaysIso, dayBoundsInTz } from '../../progress/helpers/date-tz';
import { localClock } from '../../notifications/reminders/reminder-rules';
import { assertGroupAction, type GroupAction } from '../permissions';
import {
  AGENDA_MAX_RANGE_DAYS,
  classOccurrenceOn,
  expandClass,
  isYmd,
  localInstant,
  occurrenceKey,
  type ClassRule,
  type OccurrenceRef,
} from './agenda-rules';

/** Por quanto tempo a aula de "cancelar todas" aparece riscada antes de sair. */
export const CANCELED_CLASS_VISIBLE_DAYS = 14;

export interface AgendaGroup {
  id: string;
  name: string;
  timezone: string;
  isDemo: boolean;
}

export interface AgendaMember {
  membershipId: string;
  userId: string;
  role: GroupRole;
  showPhoto: boolean;
  remind1h: boolean;
  sheetSeenAt: Date | null;
  group: AgendaGroup;
}

/**
 * A associação ativa de quem chama, conferida no service (as tools MCP não
 * passam pelo guarda). Não membro, pendente e comunidade inexistente
 * respondem igual (#92).
 */
export async function requireAgendaMember(
  prisma: PrismaService,
  userId: string,
  groupId: string,
  action: GroupAction,
): Promise<AgendaMember> {
  const m = await prisma.groupMembership.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: {
      id: true,
      role: true,
      status: true,
      agendaShowPhoto: true,
      agendaRemind1h: true,
      agendaSheetSeenAt: true,
      group: { select: { id: true, name: true, timezone: true, isDemo: true } },
    },
  });
  if (!m || m.status !== MembershipStatus.ACTIVE) throw new NotFoundException('Group not found');
  assertGroupAction(m, action, 'Seu papel não monta a agenda desta comunidade');
  return {
    membershipId: m.id,
    userId,
    role: m.role,
    showPhoto: m.agendaShowPhoto,
    remind1h: m.agendaRemind1h,
    sheetSeenAt: m.agendaSheetSeenAt,
    group: m.group,
  };
}

/** Uma ocorrência calculada, com tudo o que as duas visões (membro e equipe) usam. */
export interface Occurrence {
  key: string;
  ref: OccurrenceRef;
  kind: 'class' | 'event';
  sourceId: string;
  title: string;
  modality: string | null;
  date: string;
  startMinute: number;
  startsAt: Date;
  endsAt: Date;
  durationMin: number;
  hostName: string | null;
  room: string | null;
  location: string | null;
  online: boolean;
  onlineUrl: string | null;
  bookingUrl: string | null;
  description: string | null;
  coverFileId: string | null;
  status: AgendaStatus;
  canceled: boolean;
  canceledReason: string | null;
  rescheduledTo: Date | null;
  edited: boolean;
}

export type ClassRow = GroupClass & { exceptions: GroupAgendaException[] };

export function classRule(c: GroupClass): ClassRule {
  return {
    id: c.id,
    weekdays: c.weekdays,
    startMinute: c.startMinute,
    durationMin: c.durationMin,
    hostName: c.hostName,
    room: c.room,
    activeFrom: c.activeFrom,
    activeUntil: c.activeUntil,
  };
}

/** A aula de "cancelar todas" some depois de duas semanas riscada. */
function canceledClassHides(c: GroupClass, date: string): boolean {
  return (
    c.status === AgendaStatus.CANCELED &&
    c.canceledFrom !== null &&
    date > addDaysIso(c.canceledFrom, CANCELED_CLASS_VISIBLE_DAYS - 1)
  );
}

function classCanceledOn(c: GroupClass, date: string): boolean {
  return c.status === AgendaStatus.CANCELED && (c.canceledFrom === null || date >= c.canceledFrom);
}

function fromClass(
  c: GroupClass,
  o: NonNullable<ReturnType<typeof classOccurrenceOn>>,
  timezone: string,
): Occurrence {
  const startsAt = localInstant(o.date, o.startMinute, timezone);
  const inteira = classCanceledOn(c, o.date);
  return {
    key: occurrenceKey({ kind: 'class', classId: c.id, date: o.date }),
    ref: { kind: 'class', classId: c.id, date: o.date },
    kind: 'class',
    sourceId: c.id,
    title: c.title,
    modality: c.modality,
    date: o.date,
    startMinute: o.startMinute,
    startsAt,
    endsAt: new Date(startsAt.getTime() + o.durationMin * 60_000),
    durationMin: o.durationMin,
    hostName: o.hostName,
    room: o.room,
    location: null,
    online: false,
    onlineUrl: null,
    bookingUrl: c.bookingUrl,
    description: c.description,
    coverFileId: null,
    status: c.status,
    canceled: o.canceled || inteira,
    canceledReason: o.canceled ? o.reason : inteira ? c.canceledReason : null,
    rescheduledTo: null,
    edited: o.edited,
  };
}

export function classOccurrences(
  c: ClassRow,
  from: string,
  to: string,
  timezone: string,
): Occurrence[] {
  return expandClass(classRule(c), c.exceptions, from, to)
    .filter((o) => !canceledClassHides(c, o.date))
    .map((o) => fromClass(c, o, timezone));
}

export function classOccurrence(c: ClassRow, date: string, timezone: string): Occurrence | null {
  if (canceledClassHides(c, date)) return null;
  const o = classOccurrenceOn(
    classRule(c),
    date,
    c.exceptions.find((e) => e.date === date),
  );
  return o ? fromClass(c, o, timezone) : null;
}

export function eventOccurrence(e: GroupEvent, timezone: string): Occurrence {
  const clock = localClock(e.startsAt, timezone);
  return {
    key: occurrenceKey({ kind: 'event', eventId: e.id }),
    ref: { kind: 'event', eventId: e.id },
    kind: 'event',
    sourceId: e.id,
    title: e.title,
    modality: e.modality,
    date: clock.date,
    startMinute: clock.minute,
    startsAt: e.startsAt,
    endsAt: new Date(e.startsAt.getTime() + e.durationMin * 60_000),
    durationMin: e.durationMin,
    hostName: e.hostName,
    room: null,
    location: e.location,
    online: e.online,
    onlineUrl: e.onlineUrl,
    bookingUrl: e.bookingUrl,
    description: e.description,
    coverFileId: e.coverFileId,
    status: e.status,
    canceled: e.status === AgendaStatus.CANCELED,
    canceledReason: e.status === AgendaStatus.CANCELED ? e.canceledReason : null,
    rescheduledTo: e.status === AgendaStatus.CANCELED ? e.rescheduledTo : null,
    edited: false,
  };
}

/** Rascunho só para a equipe; o membro vê o publicado e o cancelado (riscado). */
function statusWhere(includeDrafts: boolean): Prisma.EnumAgendaStatusFilter | undefined {
  return includeDrafts ? undefined : { in: [AgendaStatus.PUBLISHED, AgendaStatus.CANCELED] };
}

/** Período pedido, com o padrão de hoje + 6 dias e o teto de 62 dias. */
export function resolveRange(
  q: { from?: string; to?: string },
  timezone: string,
  now: Date,
): { from: string; to: string } {
  const hoje = localClock(now, timezone).date;
  const from = q.from ?? hoje;
  const to = q.to ?? addDaysIso(from, 6);
  if (!isYmd(from) || !isYmd(to)) throw new BadRequestException('Datas no formato AAAA-MM-DD');
  if (to < from) throw new BadRequestException('O fim do período vem antes do começo');
  if (addDaysIso(from, AGENDA_MAX_RANGE_DAYS - 1) < to) {
    throw new BadRequestException(`O período vai até ${AGENDA_MAX_RANGE_DAYS} dias`);
  }
  return { from, to };
}

/** As ocorrências de `from` a `to` (datas locais), em ordem de começo. */
export async function loadOccurrences(
  prisma: PrismaService,
  group: AgendaGroup,
  from: string,
  to: string,
  opts: { includeDrafts: boolean },
): Promise<{ occurrences: Occurrence[]; classes: ClassRow[]; events: GroupEvent[] }> {
  const inicio = dayBoundsInTz(from, group.timezone).start;
  const fim = dayBoundsInTz(to, group.timezone).end;
  const [classes, events] = await Promise.all([
    prisma.groupClass.findMany({
      where: {
        groupId: group.id,
        status: statusWhere(opts.includeDrafts),
        activeFrom: { lte: to },
        OR: [{ activeUntil: null }, { activeUntil: { gte: from } }],
      },
      include: { exceptions: { where: { date: { gte: from, lte: to } } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.groupEvent.findMany({
      where: {
        groupId: group.id,
        status: statusWhere(opts.includeDrafts),
        startsAt: { gte: inicio, lt: fim },
      },
      orderBy: { startsAt: 'asc' },
    }),
  ]);
  const occurrences = [
    ...classes.flatMap((c) => classOccurrences(c, from, to, group.timezone)),
    ...events.map((e) => eventOccurrence(e, group.timezone)),
  ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.title.localeCompare(b.title));
  return { occurrences, classes, events };
}

/** Uma ocorrência desta comunidade pela chave. Nulo = não existe aqui (a rota responde 404). */
export async function loadOccurrence(
  prisma: PrismaService,
  group: AgendaGroup,
  ref: OccurrenceRef,
  opts: { includeDrafts: boolean },
): Promise<Occurrence | null> {
  if (ref.kind === 'class') {
    const c = await prisma.groupClass.findFirst({
      where: { id: ref.classId, groupId: group.id, status: statusWhere(opts.includeDrafts) },
      include: { exceptions: { where: { date: ref.date } } },
    });
    return c ? classOccurrence(c, ref.date, group.timezone) : null;
  }
  const e = await prisma.groupEvent.findFirst({
    where: { id: ref.eventId, groupId: group.id, status: statusWhere(opts.includeDrafts) },
  });
  return e ? eventOccurrence(e, group.timezone) : null;
}

/** Quantos membros ativos marcaram "Vou" em cada ocorrência. */
export async function interestCounts(
  prisma: PrismaService,
  groupId: string,
  keys: readonly string[],
): Promise<Map<string, number>> {
  if (keys.length === 0) return new Map();
  const rows = await prisma.agendaInterest.groupBy({
    by: ['occurrenceKey'],
    where: {
      occurrenceKey: { in: [...keys] },
      membership: { groupId, status: MembershipStatus.ACTIVE },
    },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.occurrenceKey, r._count._all]));
}
