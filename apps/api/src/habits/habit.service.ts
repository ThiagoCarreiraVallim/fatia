import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  HabitFrequency,
  HabitKind,
  HabitStatus,
  ReminderKind,
  ReminderMode,
  type Habit,
  type Prisma,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { addDaysIso, todayInTz, weekStartInTz } from '../progress/helpers/date-tz';
import {
  ALL_WEEKDAYS,
  REMINDERS_MAX,
  formatClock,
  parseClock,
} from '../notifications/reminders/reminder-rules';
import { HABIT_LIBRARY, libraryHabit, type LibraryHabit } from './habit-library';
import {
  HABITS_MAX,
  HABIT_STREAK_WINDOW,
  HABIT_VALUE_MAX,
  amountLabel,
  habitStreak,
  frequencyLabel,
  isDone,
  isDueToday,
  normalizeHabit,
  targetLabel,
  weekProgress,
  type HabitInput,
} from './habit-rules';

const NOT_FOUND = 'Habit not found';
/** Até quantos dias para trás a marcação pode ser corrigida. */
export const HABIT_LOG_BACK_DAYS = 30;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

export interface UserCtx {
  userId: string;
  timezone: string;
}

export interface HabitCreateInput extends HabitInput {
  /** "hh:mm" no fuso da pessoa; nulo ou ausente = sem lembrete. */
  reminderTime?: string | null;
  /** O modelo da biblioteca padrão de onde veio. */
  libraryKey?: string | null;
}

export type HabitUpdateInput = Partial<HabitCreateInput>;

export interface HabitView {
  id: string;
  name: string;
  emoji: string | null;
  kind: HabitKind;
  target: number | null;
  unit: string | null;
  frequency: HabitFrequency;
  weekdays: number[];
  timesPerWeek: number | null;
  status: HabitStatus;
  /** "10 min", "8 copos"; nulo no sim/não. */
  targetLabel: string | null;
  /** "Todo dia", "Seg, qua e sex", "3x por semana". */
  frequencyLabel: string;
  libraryKey: string | null;
  /** Quem da equipe mandou (Al-S2d): "Da Helena". Nulo no hábito próprio. */
  from: { name: string; community: string | null } | null;
  /** O lembrete do hábito (o sino da lista). */
  reminder: { id: string; time: string; enabled: boolean } | null;
  /** O lembrete que a equipe ou a biblioteca sugere ("hh:mm"), para pré-preencher. */
  suggestedReminderTime: string | null;
  today: { date: string; value: number; done: boolean; due: boolean };
  week: { done: number; goal: number };
  /** Dias seguidos ("13 dias", Al-S2); nulo no "N vezes por semana". */
  streak: number | null;
  /** O valor de hoje sobre a meta: "12/20 min"; nulo no sim/não. */
  progressLabel: string | null;
}

export interface HabitsToday {
  date: string;
  weekStart: string;
  /** Os ativos, na ordem da pessoa. */
  items: HabitView[];
  /** Mandados pela equipe esperando resposta (Al-S2d). */
  pending: HabitView[];
  /** "x de 5": os de hoje feitos e os de hoje. */
  done: number;
  due: number;
  /** A frase de progresso do dia. */
  message: string;
}

const INCLUDE = {
  assignedBy: { select: { name: true } },
  fromTemplate: { select: { reminderMinute: true } },
  group: { select: { name: true } },
  reminders: {
    where: { kind: ReminderKind.HABIT },
    select: { id: true, times: true, enabled: true },
    orderBy: { createdAt: 'asc' },
    take: 1,
  },
} as const satisfies Prisma.HabitInclude;

type HabitRow = Prisma.HabitGetPayload<{ include: typeof INCLUDE }>;

/** "Faltam 2 para fechar o dia", "Dia fechado". */
export function progressMessage(done: number, due: number): string {
  if (due === 0) return 'Nenhum hábito para hoje';
  if (done >= due) return 'Dia fechado. Amanhã tem mais.';
  if (done === 0) return 'Um toque marca o hábito como feito';
  const falta = due - done;
  return falta === 1 ? 'Falta 1 para fechar o dia' : `Faltam ${falta} para fechar o dia`;
}

export function weekDatesOf(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i));
}

/**
 * Hábitos da pessoa (#390, Al-S2). Toda leitura e escrita é amarrada ao
 * `userId` do contexto: o id de outra pessoa responde como inexistente. A
 * equipe não passa por aqui: ela manda pelo `GroupHabitService` e lê a
 * constância só com Hábitos liberado.
 */
@Injectable()
export class HabitService {
  constructor(private readonly prisma: PrismaService) {}

  library(): readonly LibraryHabit[] {
    return HABIT_LIBRARY;
  }

  async today(ctx: UserCtx): Promise<HabitsToday> {
    const date = todayInTz(ctx.timezone);
    const weekStart = weekStartInTz(new Date(`${date}T12:00:00Z`), ctx.timezone);
    const week = weekDatesOf(weekStart);
    const rows = await this.prisma.habit.findMany({
      where: { userId: ctx.userId, status: { in: [HabitStatus.ACTIVE, HabitStatus.PENDING] } },
      include: INCLUDE,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    const logs = await this.logsFor(
      ctx.userId,
      rows.map((r) => r.id),
      streakFrom(date, week[0]!),
      week[6]!,
    );
    const views = rows.map((r) => toView(r, date, week, logs));
    const items = views.filter((v) => v.status === HabitStatus.ACTIVE);
    const pending = views.filter((v) => v.status === HabitStatus.PENDING);
    const dueItems = items.filter((v) => v.today.due);
    const done = dueItems.filter((v) => v.today.done).length;
    return {
      date,
      weekStart,
      items,
      pending,
      done,
      due: dueItems.length,
      message: progressMessage(done, dueItems.length),
    };
  }

  /** A pessoa abriu a lista: o hábito mandado deixa de ser "não abriu" para a equipe. */
  async markPendingSeen(userId: string): Promise<void> {
    await this.prisma.habit.updateMany({
      where: { userId, status: HabitStatus.PENDING, seenAt: null },
      data: { seenAt: new Date() },
    });
  }

  async get(ctx: UserCtx, id: string): Promise<HabitView> {
    const row = await this.owned(ctx.userId, id);
    return this.viewOf(ctx, row);
  }

  async create(ctx: UserCtx, input: HabitCreateInput): Promise<HabitView> {
    const fromLibrary = input.libraryKey ? libraryHabit(input.libraryKey) : undefined;
    if (input.libraryKey && !fromLibrary) throw new BadRequestException('Modelo não encontrado');
    const data = normalizeHabit(input);
    const reminderMinute = parseReminder(input.reminderTime);
    const total = await this.prisma.habit.count({
      where: { userId: ctx.userId, status: { in: [HabitStatus.ACTIVE, HabitStatus.PENDING] } },
    });
    if (total >= HABITS_MAX) {
      throw new BadRequestException(`Até ${HABITS_MAX} hábitos por pessoa`);
    }
    const habit = await this.prisma.habit.create({
      data: {
        ...data,
        userId: ctx.userId,
        status: HabitStatus.ACTIVE,
        libraryKey: fromLibrary?.key ?? null,
        position: total,
      },
    });
    if (reminderMinute !== null) await this.setReminder(ctx.userId, habit, reminderMinute);
    return this.get(ctx, habit.id);
  }

  async update(ctx: UserCtx, id: string, patch: HabitUpdateInput): Promise<HabitView> {
    const atual = await this.owned(ctx.userId, id);
    if (atual.status !== HabitStatus.ACTIVE) {
      throw new BadRequestException('Aceite o hábito antes de mudar');
    }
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
    await this.prisma.habit.updateMany({ where: { id, userId: ctx.userId }, data });
    const updated = await this.owned(ctx.userId, id);
    if (patch.reminderTime !== undefined) {
      const minute = parseReminder(patch.reminderTime);
      if (minute === null) await this.clearReminder(ctx.userId, id);
      else await this.setReminder(ctx.userId, updated, minute);
    } else if (updated.reminders[0]) {
      // Os dias do lembrete seguem a frequência nova.
      await this.setReminder(ctx.userId, updated, updated.reminders[0].times[0] ?? 0);
    }
    return this.get(ctx, id);
  }

  async remove(ctx: UserCtx, id: string): Promise<{ deleted: true }> {
    const r = await this.prisma.habit.deleteMany({ where: { id, userId: ctx.userId } });
    if (r.count === 0) throw new NotFoundException(NOT_FOUND);
    return { deleted: true };
  }

  /**
   * Marca o dia (um toque): valor 0 apaga a marcação. Só o hábito ativo, de
   * hoje para trás, até 30 dias; o dia é o do fuso da pessoa.
   */
  async log(ctx: UserCtx, id: string, date: string, value: number): Promise<HabitView> {
    if (!DIA.test(date)) throw new BadRequestException('Data deve ser YYYY-MM-DD');
    if (!Number.isInteger(value) || value < 0 || value > HABIT_VALUE_MAX) {
      throw new BadRequestException(`O valor vai de 0 a ${HABIT_VALUE_MAX}`);
    }
    const today = todayInTz(ctx.timezone);
    if (date > today) throw new BadRequestException('Não dá para marcar um dia que não chegou');
    if (date < addDaysIso(today, -HABIT_LOG_BACK_DAYS)) {
      throw new BadRequestException(`Dá para corrigir até ${HABIT_LOG_BACK_DAYS} dias para trás`);
    }
    const habit = await this.owned(ctx.userId, id);
    if (habit.status !== HabitStatus.ACTIVE) {
      throw new BadRequestException('Aceite o hábito antes de marcar');
    }
    if (value === 0) {
      await this.prisma.habitLog.deleteMany({ where: { habitId: id, userId: ctx.userId, date } });
    } else {
      await this.prisma.habitLog.upsert({
        where: { habitId_date: { habitId: id, date } },
        create: { habitId: id, userId: ctx.userId, date, value },
        update: { value },
      });
    }
    return this.viewOf(ctx, habit);
  }

  /**
   * Aceita o hábito mandado pela equipe (Al-S2d), com o ajuste que a pessoa
   * quiser. O hábito já é dela: a equipe vê só "aceitou".
   */
  async accept(ctx: UserCtx, id: string, adjust: HabitUpdateInput = {}): Promise<HabitView> {
    const atual = await this.owned(ctx.userId, id);
    if (atual.status !== HabitStatus.PENDING) {
      throw new BadRequestException('Este hábito não espera resposta');
    }
    const data = normalizeHabit({
      name: adjust.name ?? atual.name,
      emoji: adjust.emoji !== undefined ? adjust.emoji : atual.emoji,
      kind: adjust.kind ?? atual.kind,
      target: adjust.target !== undefined ? adjust.target : atual.target,
      unit: adjust.unit !== undefined ? adjust.unit : atual.unit,
      frequency: adjust.frequency ?? atual.frequency,
      weekdays: adjust.weekdays ?? atual.weekdays,
      timesPerWeek: adjust.timesPerWeek !== undefined ? adjust.timesPerWeek : atual.timesPerWeek,
    });
    const now = new Date();
    await this.prisma.habit.updateMany({
      where: { id, userId: ctx.userId, status: HabitStatus.PENDING },
      data: { ...data, status: HabitStatus.ACTIVE, respondedAt: now, seenAt: atual.seenAt ?? now },
    });
    const minute = parseReminder(adjust.reminderTime);
    if (minute !== null)
      await this.setReminder(ctx.userId, await this.owned(ctx.userId, id), minute);
    return this.get(ctx, id);
  }

  /** Recusa simples, sem motivo: a equipe vê só "recusou". */
  async decline(ctx: UserCtx, id: string): Promise<{ declined: true }> {
    const atual = await this.owned(ctx.userId, id);
    if (atual.status !== HabitStatus.PENDING) {
      throw new BadRequestException('Este hábito não espera resposta');
    }
    const now = new Date();
    await this.prisma.habit.updateMany({
      where: { id, userId: ctx.userId, status: HabitStatus.PENDING },
      data: { status: HabitStatus.DECLINED, respondedAt: now, seenAt: atual.seenAt ?? now },
    });
    await this.clearReminder(ctx.userId, id);
    return { declined: true };
  }

  /**
   * Os hábitos da semana para o resumo (`GET /dashboard/week`): os dias com ao
   * menos um hábito feito e a constância somada. Só os ativos.
   */
  async weekSummary(
    userId: string,
    weekDates: readonly string[],
  ): Promise<{
    done: number;
    goal: number;
    daysWithHabit: string[];
    items: { id: string; name: string; emoji: string | null; done: number; goal: number }[];
  }> {
    const rows = await this.prisma.habit.findMany({
      where: { userId, status: HabitStatus.ACTIVE },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    const logs = await this.logsFor(
      userId,
      rows.map((r) => r.id),
      weekDates[0]!,
      weekDates[weekDates.length - 1]!,
    );
    const items = rows.map((r) => {
      const p = weekProgress(r, weekDates, (d) => logs.get(`${r.id}:${d}`));
      return { id: r.id, name: r.name, emoji: r.emoji, ...p };
    });
    const days = new Set<string>();
    for (const r of rows) {
      for (const d of weekDates) if (isDone(r, logs.get(`${r.id}:${d}`))) days.add(d);
    }
    return {
      done: items.reduce((a, i) => a + i.done, 0),
      goal: items.reduce((a, i) => a + i.goal, 0),
      daysWithHabit: weekDates.filter((d) => days.has(d)),
      items,
    };
  }

  // ------------------------------------------------------------------ apoio

  private async viewOf(ctx: UserCtx, row: HabitRow): Promise<HabitView> {
    const date = todayInTz(ctx.timezone);
    const week = weekDatesOf(weekStartInTz(new Date(`${date}T12:00:00Z`), ctx.timezone));
    const logs = await this.logsFor(ctx.userId, [row.id], streakFrom(date, week[0]!), week[6]!);
    return toView(row, date, week, logs);
  }

  private async logsFor(userId: string, ids: string[], from: string, to: string) {
    const out = new Map<string, number>();
    if (ids.length === 0) return out;
    const rows = await this.prisma.habitLog.findMany({
      where: { userId, habitId: { in: ids }, date: { gte: from, lte: to } },
      select: { habitId: true, date: true, value: true },
    });
    for (const l of rows) out.set(`${l.habitId}:${l.date}`, l.value);
    return out;
  }

  private async owned(userId: string, id: string): Promise<HabitRow> {
    const row = await this.prisma.habit.findFirst({
      where: { id, userId, status: { not: HabitStatus.DECLINED } },
      include: INCLUDE,
    });
    if (!row) throw new NotFoundException(NOT_FOUND);
    return row;
  }

  /** O sino do hábito: um lembrete `HABIT` de horário fixo, nos dias do hábito. */
  private async setReminder(userId: string, habit: Habit, minute: number): Promise<void> {
    const weekdays =
      habit.frequency === HabitFrequency.WEEKDAYS && habit.weekdays.length > 0
        ? habit.weekdays
        : [...ALL_WEEKDAYS];
    const existing = await this.prisma.reminder.findFirst({
      where: { userId, habitId: habit.id, kind: ReminderKind.HABIT },
      select: { id: true },
    });
    if (existing) {
      await this.prisma.reminder.updateMany({
        where: { id: existing.id, userId },
        // O horário mudou: o job recalcula o próximo envio (#524).
        data: { times: [minute], weekdays, mode: ReminderMode.TIMES, nextSendAt: null },
      });
      return;
    }
    const total = await this.prisma.reminder.count({ where: { userId } });
    if (total >= REMINDERS_MAX) {
      throw new BadRequestException(`Até ${REMINDERS_MAX} lembretes por pessoa`);
    }
    await this.prisma.reminder.create({
      data: {
        userId,
        kind: ReminderKind.HABIT,
        habitId: habit.id,
        mode: ReminderMode.TIMES,
        times: [minute],
        weekdays,
      },
    });
  }

  private async clearReminder(userId: string, habitId: string): Promise<void> {
    await this.prisma.reminder.deleteMany({ where: { userId, habitId, kind: ReminderKind.HABIT } });
  }
}

function parseReminder(time: string | null | undefined): number | null {
  if (time == null || time === '') return null;
  const minute = parseClock(time);
  if (minute === null) {
    throw new BadRequestException('Horário do lembrete deve ser hh:mm, de 5 em 5 minutos');
  }
  return minute;
}

/** Os logs desde o começo da janela da sequência (ou da semana, se vier antes). */
function streakFrom(today: string, weekStart: string): string {
  const from = addDaysIso(today, -HABIT_STREAK_WINDOW);
  return from < weekStart ? from : weekStart;
}

/** "12/20 min", "1,2/2,5 L": o valor e a meta na mesma unidade. */
function progressOf(value: number, target: number, unit: string | null): string {
  const t = amountLabel(target, unit);
  const v = amountLabel(value, unit);
  const [tn, ...tu] = t.split(' ');
  const [vn, ...vu] = v.split(' ');
  return tu.join(' ') === vu.join(' ') && tu.length ? `${vn}/${tn} ${tu.join(' ')}` : `${v}/${t}`;
}

function suggestedOf(row: HabitRow): string | null {
  const minute =
    row.fromTemplate?.reminderMinute ??
    (row.libraryKey ? (libraryHabit(row.libraryKey)?.reminderMinute ?? null) : null);
  return minute == null ? null : formatClock(minute);
}

function toView(
  row: HabitRow,
  date: string,
  week: readonly string[],
  logs: Map<string, number>,
): HabitView {
  const valueOn = (d: string) => logs.get(`${row.id}:${d}`);
  const value = valueOn(date) ?? 0;
  const reminder = row.reminders[0];
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    kind: row.kind,
    target: row.target,
    unit: row.unit,
    frequency: row.frequency,
    weekdays: row.weekdays,
    timesPerWeek: row.timesPerWeek,
    status: row.status,
    targetLabel: targetLabel(row),
    frequencyLabel: frequencyLabel(row),
    libraryKey: row.libraryKey,
    from:
      row.assignedById || row.groupId
        ? { name: row.assignedBy?.name ?? 'Equipe', community: row.group?.name ?? null }
        : null,
    reminder: reminder
      ? { id: reminder.id, time: formatClock(reminder.times[0] ?? 0), enabled: reminder.enabled }
      : null,
    suggestedReminderTime: suggestedOf(row),
    today: { date, value, done: isDone(row, value), due: isDueToday(row, date, week, valueOn) },
    week: weekProgress(row, week, valueOn),
    streak: habitStreak(row, date, valueOn, addDaysIso),
    progressLabel:
      row.kind === HabitKind.BOOLEAN || row.target == null
        ? null
        : progressOf(value, row.target, row.unit),
  };
}
