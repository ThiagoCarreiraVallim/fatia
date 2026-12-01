import { NotificationKind } from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import { HabitService } from '../../habits/habit.service';
import type { Notice, NotificationService } from '../../notifications/notification.service';
import { AchievementService } from '../achievement.service';
import { ConsistencyService } from '../consistency.service';
import { DashboardService } from '../dashboard.service';
import { StepLogService } from '../step-log.service';
import { WaterLogService } from '../water-log.service';
import { WeightLogService } from '../weight-log.service';
import { WEEK_SUMMARY_NOTICE, WeekSummaryJob } from '../week-summary-job.service';

/**
 * O resumo de domingo à noite (#390), no Postgres real: só no domingo depois
 * das 19h no fuso da pessoa, uma vez por semana, só com dia ativo e sem número
 * no texto.
 */
describe('resumo da semana no domingo (integração)', () => {
  const prisma = new PrismaService();
  const enviados: { userId: string; notice: Notice }[] = [];
  const notifications = {
    notify: (ids: string[], notice: Notice) => {
      for (const userId of ids) enviados.push({ userId, notice });
    },
  } as unknown as NotificationService;
  const consistency = new ConsistencyService(prisma);
  const dashboard = new DashboardService(
    prisma,
    new StepLogService(prisma),
    new WeightLogService(prisma),
    new WaterLogService(prisma),
    consistency,
    new AchievementService(prisma, consistency),
    { getActive: async () => null } as never,
    new HabitService(prisma),
  );
  const job = new WeekSummaryJob(prisma, dashboard, notifications);

  const stamp = `semana${Date.now()}`;
  const criados: string[] = [];
  let n = 0;
  // Domingo 29/11/2026 às 19h30 em São Paulo (UTC−3).
  const domingo1930SP = new Date(Date.UTC(2026, 10, 29, 22, 30));
  const sabado1930SP = new Date(Date.UTC(2026, 10, 28, 22, 30));
  const domingo1800SP = new Date(Date.UTC(2026, 10, 29, 21, 0));

  async function pessoa(opts: { tz?: string; ativo?: boolean; aparelho?: boolean } = {}) {
    n += 1;
    const tz = opts.tz ?? 'America/Sao_Paulo';
    const user = await prisma.user.create({
      data: {
        logtoSub: `${stamp}-${n}`,
        email: `${stamp}-${n}@test.local`,
        name: `P ${n}`,
        timezone: tz,
      },
    });
    criados.push(user.id);
    if (opts.aparelho !== false) {
      await prisma.userDevice.create({
        data: { userId: user.id, token: `ExponentPushToken[${stamp}-${n}]`, platform: 'ANDROID' },
      });
    }
    if (opts.ativo !== false) {
      // Um treino na quarta da semana (25/11): dia ativo.
      await prisma.workoutSession.create({
        data: {
          userId: user.id,
          startedAt: new Date(Date.UTC(2026, 10, 25, 12)),
          completedAt: new Date(Date.UTC(2026, 10, 25, 13)),
        },
      });
    }
    return user.id;
  }

  const para = (id: string) => enviados.filter((e) => e.userId === id);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  it('manda no domingo depois das 19h, uma vez só, sem número no texto', async () => {
    const id = await pessoa();
    enviados.splice(0);
    await job.run(sabado1930SP);
    await job.run(domingo1800SP);
    expect(para(id)).toHaveLength(0);
    await job.run(domingo1930SP);
    await job.run(new Date(domingo1930SP.getTime() + 15 * 60_000));
    expect(para(id)).toHaveLength(1);
    expect(para(id)[0]!.notice).toEqual({
      kind: NotificationKind.WEEK_SUMMARY,
      ...WEEK_SUMMARY_NOTICE,
    });
    expect(JSON.stringify(para(id)[0]!.notice)).not.toMatch(/\d/);
    const u = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(u.weekSummarySentFor).toBe('2026-11-23');
  });

  it('semana sem dia ativo não recebe; quem não tem aparelho nem entra', async () => {
    const parada = await pessoa({ ativo: false });
    const semAparelho = await pessoa({ aparelho: false });
    enviados.splice(0);
    await job.run(domingo1930SP);
    expect(para(parada)).toHaveLength(0);
    expect(para(semAparelho)).toHaveLength(0);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: semAparelho } });
    expect(u.weekSummarySentFor).toBeNull();
  });

  it('o domingo é o do fuso da pessoa', async () => {
    // 22h30 UTC de domingo já é segunda 07h30 em Tóquio.
    const toquio = await pessoa({ tz: 'Asia/Tokyo' });
    enviados.splice(0);
    await job.run(domingo1930SP);
    expect(para(toquio)).toHaveLength(0);
  });
});
