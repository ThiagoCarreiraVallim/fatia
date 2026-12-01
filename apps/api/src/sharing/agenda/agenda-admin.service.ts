import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgendaStatus,
  AutoPostKind,
  type GroupClass,
  type GroupEvent,
  type Prisma,
} from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import { NotificationService, type Notice } from '../../notifications/notification.service';
import { localClock } from '../../notifications/reminders/reminder-rules';
import { MediaService } from '../../storage/media.service';
import { publishAutoPost } from '../auto-post';
import {
  AGENDA_MIN_GOING,
  CLASS_DURATION_MAX,
  DESCRIPTION_MAX,
  DURATION_MIN,
  EVENT_DURATION_MAX,
  LOCATION_MAX,
  MODALITY_MAX,
  NAME_MAX,
  REASON_MAX,
  ROOM_MAX,
  TITLE_MAX,
  cleanLine,
  cleanText,
  cleanUrl,
  isYmd,
  localInstant,
  occurrenceKey,
  whenLabel,
} from './agenda-rules';
import {
  interestCounts,
  loadOccurrence,
  loadOccurrences,
  requireAgendaMember,
  resolveRange,
  type AgendaGroup,
} from './agenda-store';
import { refOf } from './agenda.service';
import type { CancelResult, ClassView, EventView, ManageView } from './agenda.types';

export interface ClassInput {
  title?: string;
  modality?: string;
  weekdays?: number[];
  startMinute?: number;
  durationMin?: number;
  hostName?: string | null;
  room?: string | null;
  description?: string | null;
  bookingUrl?: string | null;
  activeFrom?: string;
  activeUntil?: string | null;
  /** `true` publica (rascunho → publicado). `false` só vale para o que é rascunho. */
  publish?: boolean;
  /** "Publicar no mural também" (Pn-39e): sai uma vez, quando estiver publicado. */
  postToFeed?: boolean;
}

export interface EventInput {
  title?: string;
  modality?: string | null;
  /** O dia e o minuto no fuso da comunidade. */
  date?: string;
  startMinute?: number;
  durationMin?: number;
  location?: string | null;
  online?: boolean;
  onlineUrl?: string | null;
  hostName?: string | null;
  description?: string | null;
  bookingUrl?: string | null;
  coverFileId?: string | null;
  publish?: boolean;
  postToFeed?: boolean;
}

export interface OccurrencePatch {
  startMinute?: number | null;
  durationMin?: number | null;
  hostName?: string | null;
  room?: string | null;
}

export interface CancelInput {
  reason: string;
  /** Só esta ocorrência (padrão) ou a aula inteira dali em diante. */
  scope?: 'one' | 'all';
  /** "Nova data" do evento (Cm-24d), no fuso da comunidade. */
  rescheduledTo?: { date: string; startMinute: number } | null;
}

const ACTION = 'agenda.manage' as const;

function bad(msg: string): never {
  throw new BadRequestException(msg);
}

function requiredLine(raw: string | undefined, max: number, campo: string): string {
  const v = cleanLine(raw, max + 1);
  if (!v) bad(`${campo} é obrigatório`);
  if (v.length > max) bad(`${campo} vai até ${max} caracteres`);
  return v;
}

function optionalLine(raw: string | null | undefined, max: number, campo: string): string | null {
  const v = cleanLine(raw, max + 1);
  if (v && v.length > max) bad(`${campo} vai até ${max} caracteres`);
  return v;
}

function optionalText(raw: string | null | undefined, max: number, campo: string): string | null {
  const v = cleanText(raw, max + 1);
  if (v && v.length > max) bad(`${campo} vai até ${max} caracteres`);
  return v;
}

function url(raw: string | null | undefined, campo: string): string | null {
  const v = cleanUrl(raw);
  if (v === 'invalid') bad(`${campo}: use um link https://`);
  return v;
}

function minute(v: number | undefined | null, campo = 'Horário'): number {
  if (v == null || !Number.isInteger(v) || v < 0 || v > 1439) bad(`${campo} inválido`);
  return v;
}

function duration(v: number | undefined | null, max: number): number {
  if (v == null || !Number.isInteger(v) || v < DURATION_MIN || v > max) {
    bad(`A duração vai de ${DURATION_MIN} a ${max} minutos`);
  }
  return v;
}

function weekdays(v: number[] | undefined): number[] {
  const dias = [...new Set(v ?? [])].sort((a, b) => a - b);
  if (dias.length === 0 || dias.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
    bad('Escolha ao menos um dia da semana');
  }
  return dias;
}

function date(v: string | undefined | null, campo: string): string {
  if (!v || !isYmd(v)) bad(`${campo}: use a data AAAA-MM-DD`);
  return v;
}

/**
 * A agenda pela equipe (#397, Pn-39*, Pn-M5): criar, editar, duplicar e
 * cancelar aulas fixas e eventos. Quem pode é `agenda.manage` (dono, admin,
 * profissional e recepção). A equipe vê quantos marcaram "Vou" com 5 ou mais,
 * nunca quem. Fora do MCP (PRD §3.5).
 *
 * Os avisos: cancelamento e mudança de horário vão a quem marcou "Vou"
 * (`SCHEDULE`), uma vez por mudança de fato (cancelar de novo não avisa de
 * novo). A comunidade de demonstração não avisa ninguém (#412).
 */
@Injectable()
export class AgendaAdminService {
  clock: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly media: MediaService,
  ) {}

  // ---------------------------------------------------------------- leitura

  async manage(
    actorId: string,
    groupId: string,
    q: { from?: string; to?: string },
  ): Promise<ManageView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const { from, to } = resolveRange(q, me.group.timezone, this.clock());
    const { occurrences, classes, events } = await loadOccurrences(
      this.prisma,
      me.group,
      from,
      to,
      {
        includeDrafts: true,
      },
    );
    const counts = await interestCounts(
      this.prisma,
      groupId,
      occurrences.map((o) => o.key),
    );
    const posted = await this.postedRefs(groupId, [
      ...classes.map((c) => `c.${c.id}`),
      ...events.map((e) => `e.${e.id}`),
    ]);
    return {
      groupId,
      timezone: me.group.timezone,
      from,
      to,
      occurrences: occurrences.map((o) => {
        const n = counts.get(o.key) ?? 0;
        return {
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
          status: o.status,
          canceled: o.canceled,
          canceledReason: o.canceledReason,
          edited: o.edited,
          going: n >= AGENDA_MIN_GOING ? n : null,
        };
      }),
      classes: classes.map((c) => this.classView(c, posted)),
      events: await Promise.all(events.map((e) => this.eventView(e, me.group.timezone, posted))),
    };
  }

  async getClass(actorId: string, groupId: string, classId: string): Promise<ClassView> {
    await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const c = await this.findClass(groupId, classId);
    return this.classView(c, await this.postedRefs(groupId, [`c.${c.id}`]));
  }

  async getEvent(actorId: string, groupId: string, eventId: string): Promise<EventView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const e = await this.findEvent(groupId, eventId);
    return this.eventView(e, me.group.timezone, await this.postedRefs(groupId, [`e.${e.id}`]));
  }

  // ---------------------------------------------------------------- aulas fixas

  async createClass(actorId: string, groupId: string, input: ClassInput): Promise<ClassView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const hoje = localClock(this.clock(), me.group.timezone).date;
    const activeFrom = input.activeFrom ? date(input.activeFrom, 'Começa em') : hoje;
    const activeUntil = input.activeUntil ? date(input.activeUntil, 'Termina em') : null;
    if (activeUntil && activeUntil < activeFrom) bad('O fim vem antes do começo');
    const c = await this.prisma.groupClass.create({
      data: {
        groupId,
        title: requiredLine(input.title, TITLE_MAX, 'O nome'),
        modality: requiredLine(input.modality ?? input.title, MODALITY_MAX, 'A modalidade'),
        weekdays: weekdays(input.weekdays),
        startMinute: minute(input.startMinute),
        durationMin: duration(input.durationMin, CLASS_DURATION_MAX),
        hostName: optionalLine(input.hostName, NAME_MAX, 'O professor'),
        room: optionalLine(input.room, ROOM_MAX, 'A sala'),
        description: optionalText(input.description, DESCRIPTION_MAX, 'A descrição'),
        bookingUrl: url(input.bookingUrl, 'O link de reserva'),
        activeFrom,
        activeUntil,
        status: input.publish ? AgendaStatus.PUBLISHED : AgendaStatus.DRAFT,
      },
      include: { exceptions: true },
    });
    if (c.status === AgendaStatus.PUBLISHED && input.postToFeed)
      await this.postClass(actorId, c, me.group);
    return this.classView(c, await this.postedRefs(groupId, [`c.${c.id}`]));
  }

  /** "Editar todas": muda a aula e as próximas ocorrências (as editadas uma a uma mantêm o que mudou). */
  async updateClass(
    actorId: string,
    groupId: string,
    classId: string,
    input: ClassInput,
  ): Promise<ClassView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const atual = await this.findClass(groupId, classId);
    if (atual.status === AgendaStatus.CANCELED)
      throw new ConflictException('Esta aula foi cancelada');
    if (input.publish === false && atual.status !== AgendaStatus.DRAFT) {
      throw new ConflictException('Aula publicada não volta a rascunho: cancele as ocorrências');
    }
    const data: Prisma.GroupClassUpdateInput = {};
    if (input.title !== undefined) data.title = requiredLine(input.title, TITLE_MAX, 'O nome');
    if (input.modality !== undefined)
      data.modality = requiredLine(input.modality, MODALITY_MAX, 'A modalidade');
    if (input.weekdays !== undefined) data.weekdays = weekdays(input.weekdays);
    if (input.startMinute !== undefined) data.startMinute = minute(input.startMinute);
    if (input.durationMin !== undefined)
      data.durationMin = duration(input.durationMin, CLASS_DURATION_MAX);
    if (input.hostName !== undefined)
      data.hostName = optionalLine(input.hostName, NAME_MAX, 'O professor');
    if (input.room !== undefined) data.room = optionalLine(input.room, ROOM_MAX, 'A sala');
    if (input.description !== undefined) {
      data.description = optionalText(input.description, DESCRIPTION_MAX, 'A descrição');
    }
    if (input.bookingUrl !== undefined)
      data.bookingUrl = url(input.bookingUrl, 'O link de reserva');
    if (input.activeFrom !== undefined) data.activeFrom = date(input.activeFrom, 'Começa em');
    if (input.activeUntil !== undefined) {
      data.activeUntil = input.activeUntil ? date(input.activeUntil, 'Termina em') : null;
    }
    const from = (data.activeFrom as string | undefined) ?? atual.activeFrom;
    const until =
      data.activeUntil === undefined ? atual.activeUntil : (data.activeUntil as string | null);
    if (until && until < from) bad('O fim vem antes do começo');
    if (input.publish) data.status = AgendaStatus.PUBLISHED;
    const c = await this.prisma.groupClass.update({
      where: { id: atual.id },
      data,
      include: { exceptions: true },
    });
    if (c.status === AgendaStatus.PUBLISHED && atual.status === AgendaStatus.PUBLISHED) {
      if (c.startMinute !== atual.startMinute) await this.classTimeChanged(c, me.group);
    }
    if (c.status === AgendaStatus.PUBLISHED && input.postToFeed)
      await this.postClass(actorId, c, me.group);
    return this.classView(c, await this.postedRefs(groupId, [`c.${c.id}`]));
  }

  async duplicateClass(actorId: string, groupId: string, classId: string): Promise<ClassView> {
    await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const c = await this.findClass(groupId, classId);
    const copia = await this.prisma.groupClass.create({
      data: {
        groupId,
        title: `${c.title} (cópia)`.slice(0, TITLE_MAX),
        modality: c.modality,
        weekdays: c.weekdays,
        startMinute: c.startMinute,
        durationMin: c.durationMin,
        hostName: c.hostName,
        room: c.room,
        description: c.description,
        bookingUrl: c.bookingUrl,
        activeFrom: c.activeFrom,
        activeUntil: c.activeUntil,
        status: AgendaStatus.DRAFT,
      },
      include: { exceptions: true },
    });
    return this.classView(copia, new Set());
  }

  /** Só rascunho sai de vez: o publicado se cancela, para o membro ver riscado. */
  async deleteClass(actorId: string, groupId: string, classId: string): Promise<{ deleted: true }> {
    await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const c = await this.findClass(groupId, classId);
    if (c.status !== AgendaStatus.DRAFT) {
      throw new ConflictException('Só rascunho se apaga; a aula publicada se cancela');
    }
    await this.prisma.groupClass.delete({ where: { id: c.id } });
    return { deleted: true };
  }

  // ---------------------------------------------------------------- eventos

  async createEvent(actorId: string, groupId: string, input: EventInput): Promise<EventView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const dia = date(input.date, 'A data');
    const online = input.online ?? false;
    const coverFileId = input.coverFileId
      ? (await this.media.resolveForGroup(groupId, input.coverFileId, 'agenda_cover')).id
      : null;
    const e = await this.prisma.groupEvent.create({
      data: {
        groupId,
        title: requiredLine(input.title, TITLE_MAX, 'O nome'),
        modality: optionalLine(input.modality, MODALITY_MAX, 'O tipo'),
        startsAt: localInstant(dia, minute(input.startMinute), me.group.timezone),
        durationMin: duration(input.durationMin, EVENT_DURATION_MAX),
        location: optionalLine(input.location, LOCATION_MAX, 'O local'),
        online,
        onlineUrl: online ? url(input.onlineUrl, 'O link de acesso') : null,
        hostName: optionalLine(input.hostName, NAME_MAX, 'Quem conduz'),
        description: optionalText(input.description, DESCRIPTION_MAX, 'A descrição'),
        bookingUrl: url(input.bookingUrl, 'O link de reserva'),
        coverFileId,
        status: input.publish ? AgendaStatus.PUBLISHED : AgendaStatus.DRAFT,
      },
    });
    if (e.status === AgendaStatus.PUBLISHED && input.postToFeed)
      await this.postEvent(actorId, e, me.group);
    return this.eventView(e, me.group.timezone, await this.postedRefs(groupId, [`e.${e.id}`]));
  }

  async updateEvent(
    actorId: string,
    groupId: string,
    eventId: string,
    input: EventInput,
  ): Promise<EventView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const atual = await this.findEvent(groupId, eventId);
    if (atual.status === AgendaStatus.CANCELED)
      throw new ConflictException('Este evento foi cancelado');
    if (input.publish === false && atual.status !== AgendaStatus.DRAFT) {
      throw new ConflictException('Evento publicado não volta a rascunho: cancele o evento');
    }
    const tz = me.group.timezone;
    const antes = localClock(atual.startsAt, tz);
    const data: Prisma.GroupEventUpdateInput = {};
    if (input.title !== undefined) data.title = requiredLine(input.title, TITLE_MAX, 'O nome');
    if (input.modality !== undefined)
      data.modality = optionalLine(input.modality, MODALITY_MAX, 'O tipo');
    if (input.date !== undefined || input.startMinute !== undefined) {
      const dia = input.date !== undefined ? date(input.date, 'A data') : antes.date;
      const min = input.startMinute !== undefined ? minute(input.startMinute) : antes.minute;
      data.startsAt = localInstant(dia, min, tz);
    }
    if (input.durationMin !== undefined)
      data.durationMin = duration(input.durationMin, EVENT_DURATION_MAX);
    if (input.location !== undefined)
      data.location = optionalLine(input.location, LOCATION_MAX, 'O local');
    const online = input.online ?? atual.online;
    if (input.online !== undefined) data.online = online;
    if (input.onlineUrl !== undefined || input.online === false) {
      data.onlineUrl = online ? url(input.onlineUrl ?? atual.onlineUrl, 'O link de acesso') : null;
    }
    if (input.hostName !== undefined)
      data.hostName = optionalLine(input.hostName, NAME_MAX, 'Quem conduz');
    if (input.description !== undefined) {
      data.description = optionalText(input.description, DESCRIPTION_MAX, 'A descrição');
    }
    if (input.bookingUrl !== undefined)
      data.bookingUrl = url(input.bookingUrl, 'O link de reserva');
    let antigaCapa: string | null = null;
    if (input.coverFileId !== undefined) {
      const nova = input.coverFileId
        ? (await this.media.resolveForGroup(groupId, input.coverFileId, 'agenda_cover')).id
        : null;
      if (nova !== atual.coverFileId) {
        data.coverFile = nova ? { connect: { id: nova } } : { disconnect: true };
        antigaCapa = atual.coverFileId;
      }
    }
    if (input.publish) data.status = AgendaStatus.PUBLISHED;
    const e = await this.prisma.groupEvent.update({ where: { id: atual.id }, data });
    if (antigaCapa) await this.media.discardById(antigaCapa);
    if (e.startsAt.getTime() !== atual.startsAt.getTime()) {
      // A data do "Vou" segue o evento; o lembrete volta a valer no horário novo.
      await this.prisma.agendaInterest.updateMany({
        where: { eventId: e.id },
        data: { occurrenceDate: localClock(e.startsAt, tz).date, remindedAt: null },
      });
      if (atual.status === AgendaStatus.PUBLISHED) {
        await this.notifyInterested(
          me.group,
          { eventId: e.id },
          {
            title: `Horário mudou: ${e.title}`,
            body: `Agora ${whenLabel(e.startsAt, tz, this.clock())}, em ${me.group.name}.`,
            key: occurrenceKey({ kind: 'event', eventId: e.id }),
          },
        );
      }
    }
    if (e.status === AgendaStatus.PUBLISHED && input.postToFeed)
      await this.postEvent(actorId, e, me.group);
    return this.eventView(e, tz, await this.postedRefs(groupId, [`e.${e.id}`]));
  }

  async duplicateEvent(actorId: string, groupId: string, eventId: string): Promise<EventView> {
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const e = await this.findEvent(groupId, eventId);
    const copia = await this.prisma.groupEvent.create({
      data: {
        groupId,
        title: `${e.title} (cópia)`.slice(0, TITLE_MAX),
        modality: e.modality,
        startsAt: e.startsAt,
        durationMin: e.durationMin,
        location: e.location,
        online: e.online,
        onlineUrl: e.onlineUrl,
        hostName: e.hostName,
        description: e.description,
        bookingUrl: e.bookingUrl,
        // A capa é do evento original (um arquivo, um dono): a cópia começa sem.
        status: AgendaStatus.DRAFT,
      },
    });
    return this.eventView(copia, me.group.timezone, new Set());
  }

  async deleteEvent(actorId: string, groupId: string, eventId: string): Promise<{ deleted: true }> {
    await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const e = await this.findEvent(groupId, eventId);
    if (e.status !== AgendaStatus.DRAFT) {
      throw new ConflictException('Só rascunho se apaga; o evento publicado se cancela');
    }
    await this.prisma.groupEvent.delete({ where: { id: e.id } });
    if (e.coverFileId) await this.media.discardById(e.coverFileId);
    return { deleted: true };
  }

  // ---------------------------------------------------------------- ocorrências

  /** "Editar esta" (Pn-39c): só a aula fixa; o evento se edita inteiro. */
  async editOccurrence(
    actorId: string,
    groupId: string,
    key: string,
    patch: OccurrencePatch,
  ): Promise<{ id: string }> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    if (ref.kind !== 'class') bad('Evento se edita inteiro, em Editar');
    const antes = await this.occurrenceOrThrow(me.group, ref);
    if (antes.canceled) throw new ConflictException('Esta aula foi cancelada');
    const data = {
      ...(patch.startMinute !== undefined
        ? { startMinute: patch.startMinute === null ? null : minute(patch.startMinute) }
        : {}),
      ...(patch.durationMin !== undefined
        ? {
            durationMin:
              patch.durationMin === null ? null : duration(patch.durationMin, CLASS_DURATION_MAX),
          }
        : {}),
      ...(patch.hostName !== undefined
        ? { hostName: optionalLine(patch.hostName, NAME_MAX, 'O professor') }
        : {}),
      ...(patch.room !== undefined ? { room: optionalLine(patch.room, ROOM_MAX, 'A sala') } : {}),
    };
    await this.prisma.groupAgendaException.upsert({
      where: { classId_date: { classId: ref.classId, date: ref.date } },
      create: { classId: ref.classId, date: ref.date, ...data },
      update: data,
    });
    const depois = await this.occurrenceOrThrow(me.group, ref);
    if (
      depois.startsAt.getTime() !== antes.startsAt.getTime() &&
      antes.status === AgendaStatus.PUBLISHED
    ) {
      await this.prisma.agendaInterest.updateMany({
        where: { occurrenceKey: depois.key },
        data: { remindedAt: null },
      });
      await this.notifyInterested(
        me.group,
        { occurrenceKey: depois.key },
        {
          title: `Horário mudou: ${depois.title}`,
          body: `Agora ${whenLabel(depois.startsAt, me.group.timezone, this.clock())}, em ${me.group.name}.`,
          key: depois.key,
        },
      );
    }
    return { id: depois.key };
  }

  /**
   * Cancelar (Pn-39c, Pn-M5): só esta ocorrência, ou a aula fixa dali em diante
   * (`scope: 'all'`), ou o evento. O motivo aparece riscado na agenda e vai no
   * aviso a quem marcou "Vou". Cancelar o que já está cancelado não avisa de novo.
   */
  async cancelOccurrence(
    actorId: string,
    groupId: string,
    key: string,
    input: CancelInput,
  ): Promise<CancelResult> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const reason = requiredLine(input.reason, REASON_MAX, 'O motivo');
    const o = await this.occurrenceOrThrow(me.group, ref);
    const now = this.clock();
    const quando = whenLabel(o.startsAt, me.group.timezone, now);
    const tipo = o.kind === 'class' ? 'Aula cancelada' : 'Evento cancelado';
    const notice = {
      title: `${tipo}: ${o.title}`,
      body: `${capitalize(quando)} · ${reason}`,
      key: o.key,
    };

    if (ref.kind === 'event') {
      const novaData = input.rescheduledTo
        ? localInstant(
            date(input.rescheduledTo.date, 'A nova data'),
            minute(input.rescheduledTo.startMinute),
            me.group.timezone,
          )
        : null;
      const mudou = await this.prisma.groupEvent.updateMany({
        where: { id: ref.eventId, groupId, status: { not: AgendaStatus.CANCELED } },
        data: { status: AgendaStatus.CANCELED, canceledReason: reason, rescheduledTo: novaData },
      });
      if (mudou.count === 0) return { notified: null };
      return this.notifyInterested(me.group, { eventId: ref.eventId }, notice, o.status);
    }

    if (input.scope === 'all') {
      const mudou = await this.prisma.groupClass.updateMany({
        where: { id: ref.classId, groupId, status: { not: AgendaStatus.CANCELED } },
        data: { status: AgendaStatus.CANCELED, canceledReason: reason, canceledFrom: ref.date },
      });
      if (mudou.count === 0) return { notified: null };
      return this.notifyInterested(
        me.group,
        { classId: ref.classId, occurrenceDate: { gte: ref.date } },
        {
          ...notice,
          title: `Aula cancelada: ${o.title}`,
          body: `A partir de ${quando} · ${reason}`,
        },
        o.status,
      );
    }

    // Uma ocorrência: só quem tirar o "não cancelada" avisa (o upsert não diz se mudou).
    const criada = await this.prisma.groupAgendaException.createMany({
      data: [{ classId: ref.classId, date: ref.date, canceled: true, reason }],
      skipDuplicates: true,
    });
    const mudou =
      criada.count === 1
        ? criada
        : await this.prisma.groupAgendaException.updateMany({
            where: { classId: ref.classId, date: ref.date, canceled: false },
            data: { canceled: true, reason },
          });
    if (mudou.count === 0) return { notified: null };
    return this.notifyInterested(me.group, { occurrenceKey: o.key }, notice, o.status);
  }

  /** Desfazer o cancelamento (o engano na hora). Não avisa: o aviso de cancelamento já foi. */
  async restoreOccurrence(actorId: string, groupId: string, key: string): Promise<{ id: string }> {
    const ref = refOf(key);
    const me = await requireAgendaMember(this.prisma, actorId, groupId, ACTION);
    const o = await this.occurrenceOrThrow(me.group, ref);
    if (ref.kind === 'event') {
      await this.prisma.groupEvent.updateMany({
        where: { id: ref.eventId, groupId, status: AgendaStatus.CANCELED },
        data: { status: AgendaStatus.PUBLISHED, canceledReason: null, rescheduledTo: null },
      });
    } else if (o.status === AgendaStatus.CANCELED) {
      await this.prisma.groupClass.updateMany({
        where: { id: ref.classId, groupId },
        data: { status: AgendaStatus.PUBLISHED, canceledReason: null, canceledFrom: null },
      });
    } else {
      await this.prisma.groupAgendaException.updateMany({
        where: { classId: ref.classId, date: ref.date },
        data: { canceled: false, reason: null },
      });
    }
    return { id: o.key };
  }

  // ---------------------------------------------------------------- internos

  private async findClass(groupId: string, id: string) {
    const c = await this.prisma.groupClass.findFirst({
      where: { id, groupId },
      include: { exceptions: true },
    });
    if (!c) throw new NotFoundException('Aula não encontrada');
    return c;
  }

  private async findEvent(groupId: string, id: string): Promise<GroupEvent> {
    const e = await this.prisma.groupEvent.findFirst({ where: { id, groupId } });
    if (!e) throw new NotFoundException('Evento não encontrado');
    return e;
  }

  private async occurrenceOrThrow(group: AgendaGroup, ref: Parameters<typeof loadOccurrence>[2]) {
    const o = await loadOccurrence(this.prisma, group, ref, { includeDrafts: true });
    if (!o) throw new NotFoundException('Aula ou evento não encontrado');
    return o;
  }

  /** "Editar todas" mudou o horário: avisa quem marcou "Vou" nas próximas sem horário próprio. */
  private async classTimeChanged(c: GroupClass, group: AgendaGroup): Promise<void> {
    const hoje = localClock(this.clock(), group.timezone).date;
    const comHoraPropria = await this.prisma.groupAgendaException.findMany({
      // A ocorrência com horário próprio não mudou, e a cancelada não acontece.
      where: {
        classId: c.id,
        date: { gte: hoje },
        OR: [{ startMinute: { not: null } }, { canceled: true }],
      },
      select: { date: true },
    });
    const where: Prisma.AgendaInterestWhereInput = {
      classId: c.id,
      occurrenceDate: { gte: hoje, notIn: comHoraPropria.map((e) => e.date) },
    };
    await this.prisma.agendaInterest.updateMany({ where, data: { remindedAt: null } });
    const hora = `${String(Math.floor(c.startMinute / 60)).padStart(2, '0')}:${String(c.startMinute % 60).padStart(2, '0')}`;
    await this.notifyInterested(group, where, {
      title: `Horário mudou: ${c.title}`,
      body: `Agora às ${hora}, em ${group.name}.`,
      key: null,
    });
  }

  /**
   * O aviso a quem marcou "Vou" (`SCHEDULE`). Sai uma vez por pessoa, mesmo com
   * várias ocorrências. A demo não avisa (#412). Devolve quantos, com a regra dos 5.
   */
  private async notifyInterested(
    group: AgendaGroup,
    where: Prisma.AgendaInterestWhereInput,
    text: { title: string; body: string; key: string | null },
    status: AgendaStatus = AgendaStatus.PUBLISHED,
  ): Promise<CancelResult> {
    const rows = await this.prisma.agendaInterest.findMany({
      where: { ...where, membership: { groupId: group.id, status: 'ACTIVE' } },
      select: { membership: { select: { userId: true } } },
    });
    const userIds = [...new Set(rows.map((r) => r.membership.userId))];
    const notified = userIds.length >= AGENDA_MIN_GOING ? userIds.length : null;
    // Rascunho nunca teve "Vou"; a demo não interrompe ninguém.
    if (group.isDemo || status === AgendaStatus.DRAFT || userIds.length === 0) return { notified };
    const notice: Notice = {
      kind: 'SCHEDULE',
      title: text.title,
      body: text.body,
      url: `/community/${group.id}/agenda${text.key ? `/${text.key}` : ''}`,
    };
    this.notifications.notify(userIds, notice);
    return { notified };
  }

  private async postClass(actorId: string, c: GroupClass, group: AgendaGroup): Promise<void> {
    const dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
    const hora = `${String(Math.floor(c.startMinute / 60)).padStart(2, '0')}:${String(c.startMinute % 60).padStart(2, '0')}`;
    await publishAutoPost(this.prisma, {
      groupId: group.id,
      actorUserId: actorId,
      kind: AutoPostKind.AGENDA,
      refId: `c.${c.id}`,
      title: c.title,
      meta: `${c.weekdays.map((d) => dias[d - 1]).join(', ')} · ${hora}${c.room ? ` · ${c.room}` : ''}`,
      force: true,
    });
  }

  private async postEvent(actorId: string, e: GroupEvent, group: AgendaGroup): Promise<void> {
    await publishAutoPost(this.prisma, {
      groupId: group.id,
      actorUserId: actorId,
      kind: AutoPostKind.AGENDA,
      refId: `e.${e.id}`,
      title: e.title,
      meta: `${capitalize(whenLabel(e.startsAt, group.timezone, this.clock()))}${
        e.online ? ' · online' : e.location ? ` · ${e.location}` : ''
      }`,
      force: true,
    });
  }

  private async postedRefs(groupId: string, refs: string[]): Promise<Set<string>> {
    if (refs.length === 0) return new Set();
    const rows = await this.prisma.groupPost.findMany({
      where: { groupId, autoKind: AutoPostKind.AGENDA, autoRefId: { in: refs } },
      select: { autoRefId: true },
    });
    return new Set(rows.map((r) => r.autoRefId!));
  }

  private classView(c: GroupClass, posted: Set<string>): ClassView {
    return {
      id: c.id,
      title: c.title,
      modality: c.modality,
      weekdays: c.weekdays,
      startMinute: c.startMinute,
      durationMin: c.durationMin,
      hostName: c.hostName,
      room: c.room,
      description: c.description,
      bookingUrl: c.bookingUrl,
      activeFrom: c.activeFrom,
      activeUntil: c.activeUntil,
      status: c.status,
      canceledReason: c.canceledReason,
      postedToFeed: posted.has(`c.${c.id}`),
    };
  }

  private async eventView(
    e: GroupEvent,
    timezone: string,
    posted: Set<string>,
  ): Promise<EventView> {
    const clock = localClock(e.startsAt, timezone);
    const cover = e.coverFileId
      ? await this.media.viewOrNull(
          await this.prisma.mediaFile.findUnique({ where: { id: e.coverFileId } }),
        )
      : null;
    return {
      id: e.id,
      title: e.title,
      modality: e.modality,
      date: clock.date,
      startMinute: clock.minute,
      startsAt: e.startsAt.toISOString(),
      durationMin: e.durationMin,
      location: e.location,
      online: e.online,
      onlineUrl: e.onlineUrl,
      hostName: e.hostName,
      description: e.description,
      bookingUrl: e.bookingUrl,
      coverFileId: e.coverFileId,
      coverUrl: cover?.url ?? null,
      status: e.status,
      canceledReason: e.canceledReason,
      rescheduledTo: e.rescheduledTo?.toISOString() ?? null,
      postedToFeed: posted.has(`e.${e.id}`),
    };
  }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
