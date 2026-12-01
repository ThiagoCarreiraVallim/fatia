import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NotificationKind } from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { localClock } from '../notifications/reminders/reminder-rules';
import { DashboardService } from './dashboard.service';
import { weekStartInTz } from './helpers/date-tz';

const EVERY_MS = 15 * 60_000;
/** Domingo, a partir das 19h no fuso da pessoa (#327). */
export const WEEK_SUMMARY_MINUTE = 19 * 60;
const BATCH = 200;

/**
 * O texto do aviso. Sem número nenhum: aparece na tela bloqueada (ADR 033), e
 * a semana da pessoa é dela.
 */
export const WEEK_SUMMARY_NOTICE = {
  title: 'Sua semana está pronta',
  body: 'Veja os dias ativos, os treinos e os hábitos da semana.',
  url: '/week',
} as const;

/**
 * O resumo de domingo à noite (#390, absorve a #327). A cada 15 minutos, para
 * quem tem celular ou navegador com aviso e está no domingo depois das 19h no
 * próprio fuso, reserva a semana (`weekSummarySentFor`, um `updateMany`
 * condicionado: duas instâncias da API não mandam duas vezes) e manda o aviso
 * se a semana teve ao menos um dia ativo. A preferência `WEEK_SUMMARY` e o
 * silêncio noturno são do `NotificationService`.
 */
@Injectable()
export class WeekSummaryJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WeekSummaryJob.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.run(new Date()).catch((err: unknown) =>
        this.logger.warn(
          `Resumo da semana falhou: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Uma rodada. Devolve quantas pessoas receberam o aviso. */
  async run(now: Date): Promise<number> {
    let sent = 0;
    let cursor: string | undefined;
    for (;;) {
      const users = await this.prisma.user.findMany({
        where: {
          demoGroupId: null,
          OR: [{ devices: { some: {} } }, { webPushSubscriptions: { some: {} } }],
          ...(cursor ? { id: { gt: cursor } } : {}),
        },
        select: { id: true, timezone: true, weekSummarySentFor: true },
        orderBy: { id: 'asc' },
        take: BATCH,
      });
      if (users.length === 0) break;
      cursor = users.at(-1)!.id;
      for (const u of users) {
        try {
          if (await this.runFor(u, now)) sent += 1;
        } catch (err: unknown) {
          this.logger.warn(
            `Resumo de uma pessoa falhou: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      if (users.length < BATCH) break;
    }
    return sent;
  }

  private async runFor(
    u: { id: string; timezone: string; weekSummarySentFor: string | null },
    now: Date,
  ): Promise<boolean> {
    const clock = localClock(now, u.timezone);
    if (clock.weekday !== 7 || clock.minute < WEEK_SUMMARY_MINUTE) return false;
    const weekStart = weekStartInTz(now, u.timezone);
    if (u.weekSummarySentFor === weekStart) return false;
    const claimed = await this.prisma.user.updateMany({
      where: {
        id: u.id,
        OR: [{ weekSummarySentFor: null }, { weekSummarySentFor: { not: weekStart } }],
      },
      data: { weekSummarySentFor: weekStart },
    });
    if (claimed.count !== 1) return false;
    const week = await this.dashboard.week({ userId: u.id, timezone: u.timezone }, now);
    if (week.activeDays === 0) return false;
    this.notifications.notify([u.id], {
      kind: NotificationKind.WEEK_SUMMARY,
      ...WEEK_SUMMARY_NOTICE,
    });
    return true;
  }
}
