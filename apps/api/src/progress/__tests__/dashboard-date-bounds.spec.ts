import type { HabitService } from '../../habits/habit.service';
import { DashboardService } from '../dashboard.service';
import { dayBoundsInTz } from '../helpers/date-tz';
import type { PrismaService } from '../../common/prisma.service';
import type { StepLogService } from '../step-log.service';
import type { WeightLogService } from '../weight-log.service';
import type { WaterLogService } from '../water-log.service';
import type { ConsistencyService, StreakSummary } from '../consistency.service';
import type { AchievementService } from '../achievement.service';
import type { TrainingBlockService } from '../../workout/training-block.service';

/**
 * Este spec vive num arquivo separado do `dashboard.service.spec.ts` por um motivo que é o
 * próprio assunto do teste: **aquele spec mocka `../helpers/date-tz`**, e o mock devolve limites
 * em UTC, ignorando o fuso.
 *
 * Sob aquele mock, `dayBoundsInTz(ymd)` e `new Date(`${ymd}T00:00:00Z`)` produzem exatamente o
 * mesmo instante. Ou seja: o código correto e o código com bug de fuso são indistinguíveis, e a
 * suíte passa verde nos dois casos. Foi assim que os dois defeitos abaixo sobreviveram.
 *
 * Aqui os helpers são os **de verdade**, e o que se observa é o `where` que chega ao Prisma.
 */
describe('DashboardService — fronteiras de dia e semana', () => {
  /** Tóquio é UTC+9 sem horário de verão: erro de fuso vira offset limpo de 9h. */
  const TOKYO = 'Asia/Tokyo';

  function build() {
    const prisma = {
      meal: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      userGoals: { findUnique: jest.fn().mockResolvedValue(null) },
      workoutSession: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      weightLog: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      workoutPlan: { findMany: jest.fn().mockResolvedValue([]) },
      nutrientTarget: { findMany: jest.fn().mockResolvedValue([]) },
      inboxNotice: { count: jest.fn().mockResolvedValue(0) },
      planOffer: { findMany: jest.fn().mockResolvedValue([]) },
      professionalLink: { findMany: jest.fn().mockResolvedValue([]) },
      gymVisit: { findMany: jest.fn().mockResolvedValue([]) },
      assessmentRequest: { findMany: jest.fn().mockResolvedValue([]) },
      bodyAssessment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const stepLogs = { getStepsForDate: jest.fn().mockResolvedValue({ steps: 0 }) };
    const weightLogs = { getLatest: jest.fn().mockResolvedValue(null) };
    const waterLogs = { getForDate: jest.fn().mockResolvedValue({ totalMl: 0, logCount: 0 }) };
    const vazio = {
      periodos: 0,
      faltasUsadas: 0,
      faltasPermitidas: 0,
      periodoCorrenteEmAberto: false,
      janelaEsgotada: false,
    };
    const resumo: StreakSummary = {
      activeDays: vazio,
    };
    const streaks = {
      streak: jest.fn().mockResolvedValue(resumo),
      days: jest.fn().mockResolvedValue([]),
      streakAt: jest.fn().mockResolvedValue({ periodos: 0 }),
    };
    const habits = {
      weekSummary: jest.fn().mockResolvedValue({ done: 0, goal: 0, daysWithHabit: [], items: [] }),
    };
    const achievements = { evaluate: jest.fn().mockResolvedValue([]) };
    const trainingBlocks = { getActive: jest.fn().mockResolvedValue(null) };

    const service = new DashboardService(
      prisma as unknown as PrismaService,
      stepLogs as unknown as StepLogService,
      weightLogs as unknown as WeightLogService,
      waterLogs as unknown as WaterLogService,
      streaks as unknown as ConsistencyService,
      achievements as unknown as AchievementService,
      trainingBlocks as unknown as TrainingBlockService,
      habits as unknown as HabitService,
    );

    return { service, prisma };
  }

  describe('a virada do dia pertence a um dia só', () => {
    it('usa `lt` no fim do dia, não `lte`', async () => {
      // `dayBoundsInTz` devolve `end` = meia-noite do dia SEGUINTE. Com `lte`, o instante exato
      // da virada casa nos dois dias: a mesma refeição soma no dia que acabou e no que começou.
      //
      // O resto do produto (nutrition-summary, nutrient-target, meal) sempre usou `lt`. Só o
      // dashboard divergia — então o mesmo dado dava dois totais diferentes conforme a tela.
      const { service, prisma } = build();

      await service.today({ userId: 'user-A', timezone: TOKYO });

      const where = prisma.meal.findMany.mock.calls[0][0].where;
      expect(where.eatenAt).toHaveProperty('lt');
      expect(where.eatenAt).not.toHaveProperty('lte');

      // E o limite tem que ser exatamente 24h depois do início — nem 1ms a mais.
      expect(where.eatenAt.lt.getTime() - where.eatenAt.gte.getTime()).toBe(86_400_000);
    });

    it('aplica a mesma fronteira à sessão de treino concluída no dia', async () => {
      const { service, prisma } = build();

      await service.today({ userId: 'user-A', timezone: TOKYO });

      // O `findFirst` de sessão concluída é o segundo; o primeiro busca sessão em andamento.
      const completed = prisma.workoutSession.findFirst.mock.calls
        .map((c) => c[0].where)
        .find((w) => w.completedAt && typeof w.completedAt === 'object');

      expect(completed?.completedAt).toHaveProperty('lt');
      expect(completed?.completedAt).not.toHaveProperty('lte');
    });
  });

  // A janela semanal de treino saiu daqui: quem a monta agora é o `ConsistencyService`, e os casos
  // (segunda 07:00 em Tóquio dentro da janela, `lt` no fim, sete dias exatos) vivem em
  // `consistency.service.spec.ts` — que também usa os helpers reais, pelo mesmo motivo deste arquivo.

  describe('o resumo da semana', () => {
    afterEach(() => jest.useRealTimers());

    it('janela de segunda a domingo no fuso, com `lt` na meia-noite seguinte', async () => {
      // Quarta, 14/01/2026 em Tóquio: a semana vai de 12/01 a 18/01 locais.
      jest.useFakeTimers({ now: new Date('2026-01-14T03:00:00Z') });
      const { service, prisma } = build();

      await service.week({ userId: 'user-A', timezone: TOKYO });

      for (const call of [prisma.meal.findMany, prisma.weightLog.findMany]) {
        // A última chamada é a da semana; a de refeição antes dela é a semana anterior.
        const range = Object.values(call.mock.calls.at(-1)[0].where).find(
          (v) => v && typeof v === 'object' && 'gte' in v,
        ) as { gte: Date; lt: Date };
        expect(range.gte.toISOString()).toBe('2026-01-11T15:00:00.000Z');
        expect(range.lt.toISOString()).toBe('2026-01-18T15:00:00.000Z');
        expect(range).not.toHaveProperty('lte');
      }
    });

    it('conta a refeição da noite no dia local dela', async () => {
      jest.useFakeTimers({ now: new Date('2026-01-14T03:00:00Z') });
      const { service, prisma } = build();
      // Duas refeições no mesmo dia local (13/01 em Tóquio), uma antes e uma depois da
      // meia-noite UTC. Agrupadas por dia UTC, viram dois dias de meia refeição cada.
      const item = { kcal: 500, proteinG: 30 };
      prisma.meal.findMany.mockResolvedValue([
        { eatenAt: new Date('2026-01-12T23:00:00Z'), items: [item] },
        { eatenAt: new Date('2026-01-13T01:00:00Z'), items: [item] },
      ]);

      const week = await service.week({ userId: 'user-A', timezone: TOKYO });

      expect(week.nutrition.avgKcal).toBe(1000);
    });
  });

  describe('o helper de limites', () => {
    it('devolve `end` como a meia-noite seguinte, e não o último instante do dia', () => {
      // Documenta o contrato de que o `lt` depende. Se alguém mudar `dayBoundsInTz` para
      // devolver 23:59:59, todo caller com `lt` passa a perder o último segundo do dia —
      // e isso tem que quebrar aqui, não em produção.
      const { start, end } = dayBoundsInTz('2026-01-15', TOKYO);

      expect(end.getTime() - start.getTime()).toBe(86_400_000);
      expect(start.toISOString()).toBe('2026-01-14T15:00:00.000Z');
    });
  });
});
