import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AgendaStatus, MembershipStatus, NotificationKind } from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import { NotificationService } from '../../notifications/notification.service';
import { addDaysIso } from '../../progress/helpers/date-tz';
import { REMINDER_LEAD_MS, whenLabel } from './agenda-rules';
import { classOccurrence, eventOccurrence } from './agenda-store';

const EVERY_MS = 60_000;
/** Interesses lidos por rodada: a janela de 1 h nunca chega perto disto. */
const BATCH = 2000;

/**
 * "Lembrar 1 h antes" (#397, Cm-24b): a cada minuto, quem marcou "Vou" numa
 * ocorrência que começa na próxima hora recebe um aviso `SCHEDULE_REMINDER`.
 *
 * Sem duplicar: o aviso só sai para quem trocou o `remindedAt` nulo (um
 * `updateMany` condicionado), então duas instâncias da API ou duas rodadas no
 * mesmo minuto mandam um só. A preferência da comunidade (`agendaRemind1h`) e a
 * do tipo de aviso (Notificações) valem as duas; o silêncio noturno fica com o
 * `NotificationService`. Cancelada não lembra; a demo (#412) não lembra ninguém.
 */
@Injectable()
export class AgendaReminderJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgendaReminderJob.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.run(new Date()).catch((err: unknown) =>
        this.logger.warn(
          `Lembretes da agenda falharam: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Uma rodada. Devolve quantos avisos saíram. */
  async run(now: Date): Promise<number> {
    // O dia UTC de ±1 cobre qualquer fuso; a hora exata é conferida abaixo.
    const dia = now.toISOString().slice(0, 10);
    const rows = await this.prisma.agendaInterest.findMany({
      where: {
        remindedAt: null,
        occurrenceDate: { gte: addDaysIso(dia, -1), lte: addDaysIso(dia, 1) },
        membership: {
          status: MembershipStatus.ACTIVE,
          agendaRemind1h: true,
          group: { isDemo: false },
        },
      },
      include: {
        membership: {
          select: { userId: true, group: { select: { id: true, name: true, timezone: true } } },
        },
        groupClass: { include: { exceptions: true } },
        event: true,
      },
      // Os mais próximos primeiro: num lote cheio, quem tem aula agora não fica para trás.
      orderBy: [{ occurrenceDate: 'asc' }, { createdAt: 'asc' }],
      take: BATCH,
    });
    let enviados = 0;
    for (const r of rows) {
      const g = r.membership.group;
      const o = r.groupClass
        ? r.groupClass.status === AgendaStatus.PUBLISHED
          ? classOccurrence(r.groupClass, r.occurrenceDate, g.timezone)
          : null
        : r.event && r.event.status === AgendaStatus.PUBLISHED
          ? eventOccurrence(r.event, g.timezone)
          : null;
      if (!o || o.canceled) continue;
      const falta = o.startsAt.getTime() - now.getTime();
      if (falta <= 0 || falta > REMINDER_LEAD_MS) continue;
      const reservado = await this.prisma.agendaInterest.updateMany({
        where: { id: r.id, remindedAt: null },
        data: { remindedAt: now },
      });
      if (reservado.count !== 1) continue;
      this.notifications.notify([r.membership.userId], {
        kind: NotificationKind.SCHEDULE_REMINDER,
        title: `${o.title} ${whenLabel(o.startsAt, g.timezone, now)}`,
        body: `Você marcou Vou em ${g.name}.${o.room ? ` ${o.room}.` : o.location ? ` ${o.location}.` : ''}`,
        url: `/community/${g.id}/agenda/${o.key}`,
      });
      enviados += 1;
    }
    return enviados;
  }
}
