import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  GroupRole,
  HabitStatus,
  MembershipStatus,
  NotificationKind,
  ShareScope,
  type HabitFrequency,
  type HabitKind,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { formatClock, parseClock } from '../notifications/reminders/reminder-rules';
import { todayInTz, weekStartInTz } from '../progress/helpers/date-tz';
import { requireContentRole } from './content-roles';
import { ProfessionalAccessService } from './professional-access.service';
import { accompaniedOnly } from './team-reach';
import { HABIT_LIBRARY } from '../habits/habit-library';
import {
  frequencyLabel,
  normalizeHabit,
  targetLabel,
  weekProgress,
  type HabitInput,
} from '../habits/habit-rules';
import { weekDatesOf } from '../habits/habit.service';

const FORBIDDEN = 'Seu papel não envia hábitos para as pessoas';
const TEMPLATE_NOT_FOUND = 'Habit template not found';
const MEMBER_NOT_FOUND = 'Membership not found';
/** A constância vai para a trilha da pessoa com este nome. */
export const HABIT_CONSISTENCY_ACTION = 'habits.consistency';
/** Agregado só com 5 ou mais pessoas (a regra do `MIN_CELL`). */
export const MIN_AGGREGATE = 5;
export const MAX_HABIT_RECIPIENTS = 200;
/** Modelos por comunidade: a biblioteca cabe numa tela. */
export const HABIT_TEMPLATES_MAX = 100;

export interface TemplateInput extends HabitInput {
  /** "Sugerir lembrete" (Pn-34b), "hh:mm". */
  reminderTime?: string | null;
}

export interface HabitTemplateView {
  id: string;
  /** `community` = modelo da comunidade; `library` = da biblioteca padrão. */
  source: 'community' | 'library';
  name: string;
  emoji: string | null;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
  reminderTime: string | null;
  targetLabel: string | null;
  frequencyLabel: string;
  /** Quantas pessoas receberam (só nos da comunidade). */
  sentCount: number;
}

export interface GroupHabitsView {
  library: HabitTemplateView[];
  community: HabitTemplateView[];
}

/** O estado do envio para uma pessoa, na tabela do Pn-34 "Enviado". */
export type HabitSendStatus = 'NOT_OPENED' | 'OPENED' | 'ACCEPTED' | 'DECLINED';

export interface HabitSendRow {
  membershipId: string | null;
  name: string;
  status: HabitSendStatus;
  /** "2 de 3" na semana, só de quem liberou Hábitos para quem olha. */
  week: { done: number; goal: number } | null;
  /** Aceitou, mas não compartilha Hábitos: "não compartilha" (só o estado). */
  notShared: boolean;
  sentAt: Date;
}

export interface HabitSendStatusView {
  template: HabitTemplateView;
  rows: HabitSendRow[];
  /** Média da constância de quem compartilha; nula com menos de 5. */
  averagePercent: number | null;
  sharingCount: number;
}

export interface HabitRecipient {
  membershipId: string;
  name: string;
  /** Já tem este hábito (esperando ou ativo): um envio de novo não duplica. */
  alreadyHas: boolean;
}

/**
 * Hábitos da equipe (#390, Pn-34 e Pn-34b): a biblioteca da comunidade, o
 * envio para alunos e a tabela de quem aceitou.
 *
 * Montar e mandar é `content.publish`? Não: mandar é falar com uma pessoa, e
 * segue o envio de planos (#405). Quem manda precisa de `habit.send` (a equipe
 * que recebe vínculo) e de `ProfessionalLink` ativo com cada pessoa do lote,
 * dentro do recorte "profissionais veem só quem acompanham". Um id que falhe
 * barra o lote, e responde como inexistente.
 *
 * A constância da tabela é dado de Hábitos: passa por `assertReadable`, com a
 * linha na trilha da pessoa, e some ("não compartilha") sem o escopo.
 */
@Injectable()
export class GroupHabitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProfessionalAccessService,
    private readonly notifications: NotificationService,
  ) {}

  async list(actorId: string, groupId: string): Promise<GroupHabitsView> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    const visiveis = (await this.linkedMembers(actorId, groupId)).map((m) => m.userId);
    const rows = await this.prisma.habitTemplate.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      // "Enviado para N": só quem quem olha acompanha, como a tabela do envio.
      include: { _count: { select: { habits: { where: { userId: { in: visiveis } } } } } },
    });
    return {
      library: HABIT_LIBRARY.map((h) => ({
        id: `library:${h.key}`,
        source: 'library' as const,
        name: h.name,
        emoji: h.emoji,
        kind: h.kind,
        target: h.target,
        unit: h.unit,
        frequency: h.frequency,
        weekdays: h.weekdays,
        timesPerWeek: h.timesPerWeek,
        reminderTime: h.reminderMinute == null ? null : formatClock(h.reminderMinute),
        targetLabel: targetLabel(h),
        frequencyLabel: frequencyLabel(h),
        sentCount: 0,
      })),
      community: rows.map((r) => templateView(r, r._count.habits)),
    };
  }

  async create(actorId: string, groupId: string, input: TemplateInput): Promise<HabitTemplateView> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    const data = normalizeHabit(input);
    const total = await this.prisma.habitTemplate.count({ where: { groupId } });
    if (total >= HABIT_TEMPLATES_MAX) {
      throw new BadRequestException(`Até ${HABIT_TEMPLATES_MAX} hábitos na biblioteca`);
    }
    const row = await this.prisma.habitTemplate.create({
      data: {
        ...data,
        groupId,
        createdById: actorId,
        reminderMinute: reminderOf(input.reminderTime),
      },
    });
    return templateView(row, 0);
  }

  async update(
    actorId: string,
    groupId: string,
    id: string,
    patch: Partial<TemplateInput>,
  ): Promise<HabitTemplateView> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    const atual = await this.template(groupId, id);
    const data = normalizeHabit({
      name: patch.name ?? atual.name,
      emoji: patch.emoji !== undefined ? patch.emoji : atual.emoji,
      kind: patch.kind ?? atual.kind,
      target: patch.target !== undefined ? patch.target : atual.target,
      unit: patch.unit !== undefined ? patch.unit : atual.unit,
      frequency: patch.frequency ?? atual.frequency,
      weekdays: patch.weekdays ?? atual.weekdays,
      timesPerWeek: patch.timesPerWeek !== undefined ? patch.timesPerWeek : atual.timesPerWeek,
    });
    const reminderMinute =
      patch.reminderTime !== undefined ? reminderOf(patch.reminderTime) : atual.reminderMinute;
    // Muda o modelo, não o que já foi mandado: o hábito já é de cada pessoa.
    await this.prisma.habitTemplate.updateMany({
      where: { id, groupId },
      data: { ...data, reminderMinute },
    });
    const row = await this.template(groupId, id);
    return templateView(
      row,
      await this.prisma.habit.count({
        where: {
          fromTemplateId: id,
          groupId,
          userId: { in: (await this.linkedMembers(actorId, groupId)).map((m) => m.userId) },
        },
      }),
    );
  }

  async remove(actorId: string, groupId: string, id: string): Promise<{ deleted: true }> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    // O hábito mandado fica com a pessoa; só perde o elo com o modelo.
    const r = await this.prisma.habitTemplate.deleteMany({ where: { id, groupId } });
    if (r.count === 0) throw new NotFoundException(TEMPLATE_NOT_FOUND);
    return { deleted: true };
  }

  /** Para quem dá para mandar: membros com vínculo ativo com quem manda. */
  async recipients(
    actorId: string,
    groupId: string,
    templateId: string,
  ): Promise<HabitRecipient[]> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    await this.template(groupId, templateId);
    const pessoas = await this.linkedMembers(actorId, groupId);
    const ja = await this.prisma.habit.findMany({
      where: {
        fromTemplateId: templateId,
        groupId,
        userId: { in: pessoas.map((p) => p.userId) },
        status: { in: [HabitStatus.PENDING, HabitStatus.ACTIVE] },
      },
      select: { userId: true },
    });
    const tem = new Set(ja.map((h) => h.userId));
    return pessoas
      .map((p) => ({ membershipId: p.id, name: p.user.name, alreadyHas: tem.has(p.userId) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  /**
   * Manda o modelo a cada pessoa do lote: vira um hábito `PENDING` dela, que
   * ela aceita (com ajuste) ou recusa. Quem já tem o hábito deste modelo
   * (esperando ou ativo) fica de fora, sem erro.
   */
  async send(
    actorId: string,
    groupId: string,
    templateId: string,
    membershipIds: string[],
  ): Promise<{ sent: number; skipped: number }> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    const tpl = await this.template(groupId, templateId);
    const pedidos = [...new Set(membershipIds)];
    if (pedidos.length === 0) throw new BadRequestException('Escolha ao menos uma pessoa');
    if (pedidos.length > MAX_HABIT_RECIPIENTS) {
      throw new BadRequestException(`Até ${MAX_HABIT_RECIPIENTS} pessoas por envio`);
    }
    const pode = new Map((await this.linkedMembers(actorId, groupId)).map((m) => [m.id, m]));
    const alvo = pedidos.map((id) => {
      const m = pode.get(id);
      if (!m) throw new NotFoundException(MEMBER_NOT_FOUND);
      return m;
    });
    const ja = new Set(
      (
        await this.prisma.habit.findMany({
          where: {
            fromTemplateId: templateId,
            groupId,
            userId: { in: alvo.map((a) => a.userId) },
            status: { in: [HabitStatus.PENDING, HabitStatus.ACTIVE] },
          },
          select: { userId: true },
        })
      ).map((h) => h.userId),
    );
    const novos = alvo.filter((a) => !ja.has(a.userId));
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { name: true },
    });
    await this.prisma.habit.createMany({
      data: novos.map((a) => ({
        userId: a.userId,
        name: tpl.name,
        emoji: tpl.emoji,
        kind: tpl.kind,
        target: tpl.target,
        unit: tpl.unit,
        frequency: tpl.frequency,
        weekdays: tpl.weekdays,
        timesPerWeek: tpl.timesPerWeek,
        status: HabitStatus.PENDING,
        fromTemplateId: tpl.id,
        assignedById: actorId,
        groupId,
        position: 999,
      })),
    });
    if (novos.length > 0) {
      const first = actor?.name.trim().split(/\s+/)[0] ?? 'Sua equipe';
      // O nome do hábito não vai para a tela bloqueada: pode ser de saúde.
      this.notifications.notify(
        novos.map((a) => a.userId),
        {
          kind: NotificationKind.PLAN_RECEIVED,
          title: `${first} mandou um hábito`,
          body: 'Toque para aceitar, ajustar ou recusar.',
          url: '/habits',
        },
      );
    }
    return { sent: novos.length, skipped: alvo.length - novos.length };
  }

  /** "Enviado para 4 alunos" (Pn-34): quem aceitou, recusou ou nem abriu, e a constância. */
  async status(actorId: string, groupId: string, templateId: string): Promise<HabitSendStatusView> {
    await requireContentRole(this.prisma, actorId, groupId, 'habit.send', FORBIDDEN);
    const tpl = await this.template(groupId, templateId);
    const { timezone: tz } = await this.prisma.group.findUniqueOrThrow({
      where: { id: groupId },
      select: { timezone: true },
    });
    // A mesma regra do envio: só quem quem olha acompanha (vínculo ativo e o
    // recorte "só quem acompanha"), e só quem ainda é membro ativo (ADR 052, 5).
    const visiveis = await this.linkedMembers(actorId, groupId);
    const mOf = new Map(visiveis.map((m) => [m.userId, m.id]));
    const habits = await this.prisma.habit.findMany({
      where: { fromTemplateId: templateId, groupId, userId: { in: [...mOf.keys()] } },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { name: true } } },
    });
    const rows: HabitSendRow[] = [];
    for (const h of habits) {
      const membershipId = mOf.get(h.userId) ?? null;
      const status: HabitSendStatus =
        h.status === HabitStatus.ACTIVE
          ? 'ACCEPTED'
          : h.status === HabitStatus.PENDING
            ? h.seenAt
              ? 'OPENED'
              : 'NOT_OPENED'
            : 'DECLINED';
      let week: { done: number; goal: number } | null = null;
      if (status === 'ACCEPTED' && membershipId) {
        week = await this.readWeek(actorId, membershipId, h.id, tz);
      }
      rows.push({
        membershipId,
        name: h.user.name,
        status,
        week,
        notShared: status === 'ACCEPTED' && week === null,
        sentAt: h.createdAt,
      });
    }
    const sharing = rows.filter((r) => r.week && r.week.goal > 0);
    const averagePercent =
      sharing.length >= MIN_AGGREGATE
        ? Math.round(
            (sharing.reduce((a, r) => a + r.week!.done / r.week!.goal, 0) / sharing.length) * 100,
          )
        : null;
    return {
      template: templateView(tpl, habits.length),
      rows,
      averagePercent,
      sharingCount: sharing.length,
    };
  }

  /**
   * A constância da semana de um hábito da pessoa, pela porta de leitura:
   * sem Hábitos liberado para quem olha, nulo (e a recusa fica na trilha).
   */
  private async readWeek(
    actorId: string,
    membershipId: string,
    habitId: string,
    timezone: string,
  ): Promise<{ done: number; goal: number } | null> {
    let subjectId: string;
    try {
      subjectId = await this.access.assertReadable(
        actorId,
        membershipId,
        ShareScope.HABITS,
        HABIT_CONSISTENCY_ACTION,
      );
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
    const habit = await this.prisma.habit.findFirst({ where: { id: habitId, userId: subjectId } });
    if (!habit) return null;
    // A semana da tabela é a da comunidade: a mesma para todas as linhas.
    const today = todayInTz(timezone);
    const week = weekDatesOf(weekStartInTz(new Date(`${today}T12:00:00Z`), timezone));
    const logs = await this.prisma.habitLog.findMany({
      where: { habitId, userId: subjectId, date: { gte: week[0]!, lte: week[6]! } },
      select: { date: true, value: true },
    });
    const byDate = new Map(logs.map((l) => [l.date, l.value]));
    return weekProgress(habit, week, (d) => byDate.get(d));
  }

  private async template(groupId: string, id: string) {
    const row = await this.prisma.habitTemplate.findFirst({ where: { id, groupId } });
    if (!row) throw new NotFoundException(TEMPLATE_NOT_FOUND);
    return row;
  }

  private async linkedMembers(actorId: string, groupId: string) {
    const [links, meus] = await Promise.all([
      this.prisma.professionalLink.findMany({
        where: { professionalId: actorId, groupId, revokedAt: null },
        select: { subjectUserId: true },
      }),
      accompaniedOnly(this.prisma, actorId, groupId),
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
}

function reminderOf(time: string | null | undefined): number | null {
  if (time == null || time === '') return null;
  const m = parseClock(time);
  if (m === null)
    throw new BadRequestException('Horário do lembrete deve ser hh:mm, de 5 em 5 minutos');
  return m;
}

function templateView(
  r: {
    id: string;
    name: string;
    emoji: string | null;
    kind: HabitKind;
    target: number | null;
    unit: string | null;
    frequency: HabitFrequency;
    weekdays: number[];
    timesPerWeek: number | null;
    reminderMinute: number | null;
  },
  sentCount: number,
): HabitTemplateView {
  return {
    id: r.id,
    source: 'community',
    name: r.name,
    emoji: r.emoji,
    kind: r.kind,
    target: r.target,
    unit: r.unit,
    frequency: r.frequency,
    weekdays: r.weekdays,
    timesPerWeek: r.timesPerWeek,
    reminderTime: r.reminderMinute == null ? null : formatClock(r.reminderMinute),
    targetLabel: targetLabel(r),
    frequencyLabel: frequencyLabel(r),
    sentCount,
  };
}
