import type { HabitService } from '../../habits/habit.service';
import { DashboardService } from '../dashboard.service';
import type { PrismaService } from '../../common/prisma.service';
import type { StepLogService } from '../step-log.service';
import type { WeightLogService } from '../weight-log.service';
import type { WaterLogService } from '../water-log.service';
import type { ConsistencyService, StreakSummary } from '../consistency.service';
import type { AchievementService } from '../achievement.service';
import type { TrainingBlockService } from '../../workout/training-block.service';

jest.mock('../helpers/date-tz', () => ({
  todayInTz: jest.fn(() => '2026-01-15'),
  addDaysIso: jest.fn((ymd: string, days: number) => {
    const [y, m, d] = ymd.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }),
  weekStartInTz: jest.fn((date: Date) => {
    const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dow = utc.getUTCDay();
    const offset = dow === 0 ? -6 : 1 - dow;
    utc.setUTCDate(utc.getUTCDate() + offset);
    return utc.toISOString().slice(0, 10);
  }),
  dateInTz: jest.fn((date: Date) => date.toISOString().slice(0, 10)),
  dayBoundsInTz: jest.fn((ymd: string) => {
    const start = new Date(`${ymd}T00:00:00.000Z`);
    return { start, end: new Date(start.getTime() + 86_400_000) };
  }),
}));

type MockPrisma = {
  meal: { findMany: jest.Mock; count: jest.Mock };
  userGoals: { findUnique: jest.Mock };
  workoutSession: { findFirst: jest.Mock; findMany: jest.Mock; count: jest.Mock };
  weightLog: { findMany: jest.Mock; findFirst: jest.Mock };
  workoutPlan: { findMany: jest.Mock };
  nutrientTarget: { findMany: jest.Mock };
  inboxNotice: { count: jest.Mock };
  planOffer: { findMany: jest.Mock };
  questionnaireResponse: { findMany: jest.Mock };
  professionalLink: { findMany: jest.Mock };
  gymVisit: { findMany: jest.Mock };
  assessmentRequest: { findMany: jest.Mock };
  bodyAssessment: { findMany: jest.Mock };
};

/**
 * As sequências saíram daqui para o `ConsistencyService` — e os testes delas saíram para
 * `consistency.service.spec.ts`, que usa os helpers de fuso REAIS. Um teste de streak escrito neste
 * arquivo herdaria o `jest.mock('../helpers/date-tz')` do topo e não poderia pegar bug de fuso,
 * que é o defeito que streak mais tem.
 */
const STREAK_VAZIO = {
  periodos: 0,
  faltasUsadas: 0,
  faltasPermitidas: 0,
  periodoCorrenteEmAberto: false,
  janelaEsgotada: false,
};

const RESUMO_DE_STREAK: StreakSummary = {
  activeDays: STREAK_VAZIO,
};

type MockStepLogs = {
  getStepsForDate: jest.Mock;
};

type MockWeightLogs = {
  getLatest: jest.Mock;
};

type MockWaterLogs = {
  getForDate: jest.Mock;
};

const makePrisma = (): MockPrisma => ({
  meal: { findMany: jest.fn(), count: jest.fn() },
  userGoals: { findUnique: jest.fn() },
  workoutSession: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  weightLog: { findMany: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
  workoutPlan: { findMany: jest.fn().mockResolvedValue([]) },
  nutrientTarget: { findMany: jest.fn().mockResolvedValue([]) },
  inboxNotice: { count: jest.fn().mockResolvedValue(0) },
  planOffer: { findMany: jest.fn().mockResolvedValue([]) },
  questionnaireResponse: { findMany: jest.fn().mockResolvedValue([]) },
  professionalLink: { findMany: jest.fn().mockResolvedValue([]) },
  gymVisit: { findMany: jest.fn().mockResolvedValue([]) },
  assessmentRequest: { findMany: jest.fn().mockResolvedValue([]) },
  bodyAssessment: { findMany: jest.fn().mockResolvedValue([]) },
});

const makeStepLogs = (): MockStepLogs => ({ getStepsForDate: jest.fn() });
const makeWeightLogs = (): MockWeightLogs => ({ getLatest: jest.fn() });
const makeWaterLogs = (): MockWaterLogs => ({ getForDate: jest.fn() });

const makeItem = (
  overrides: Partial<Record<string, number>> = {},
): {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  nutrients?: unknown;
  foodName?: string;
} => ({
  kcal: 500,
  proteinG: 30,
  carbsG: 60,
  fatG: 15,
  ...overrides,
});

const makeMeal = (
  items: ReturnType<typeof makeItem>[],
  eatenAt = new Date('2026-01-15T12:00:00Z'),
) => ({
  id: 'meal-1',
  userId: 'user-A',
  eatenAt,
  items,
});

const makeGoals = (overrides: Partial<Record<string, number | null>> = {}) => ({
  kcalMin: 1800,
  kcalMax: 2200,
  dailyStepsTarget: 8000,
  weeklyWorkouts: 4,
  ...overrides,
});

describe('DashboardService', () => {
  let prisma: MockPrisma;
  let stepLogs: MockStepLogs;
  let weightLogs: MockWeightLogs;
  let waterLogs: MockWaterLogs;
  let streaks: { streak: jest.Mock; days: jest.Mock; streakAt: jest.Mock };
  let habits: { weekSummary: jest.Mock };
  let achievements: { evaluate: jest.Mock; list: jest.Mock };
  let trainingBlocks: { getActive: jest.Mock };
  let service: DashboardService;
  const ctx = { userId: 'user-A', timezone: 'UTC' };

  beforeEach(() => {
    prisma = makePrisma();
    stepLogs = makeStepLogs();
    weightLogs = makeWeightLogs();
    waterLogs = makeWaterLogs();
    // Default: zero água logada — testes que precisam override fazem manualmente.
    waterLogs.getForDate.mockResolvedValue({ date: '2026-01-15', totalMl: 0, logCount: 0 });
    streaks = {
      streak: jest.fn().mockResolvedValue(RESUMO_DE_STREAK),
      days: jest.fn().mockResolvedValue([]),
      streakAt: jest.fn().mockResolvedValue({ periodos: 0 }),
    };
    habits = {
      weekSummary: jest.fn().mockResolvedValue({ done: 0, goal: 0, daysWithHabit: [], items: [] }),
    };
    achievements = {
      evaluate: jest.fn().mockResolvedValue([]),
      list: jest.fn().mockResolvedValue([]),
    };
    trainingBlocks = { getActive: jest.fn().mockResolvedValue(null) };
    service = new DashboardService(
      prisma as unknown as PrismaService,
      stepLogs as unknown as StepLogService,
      weightLogs as unknown as WeightLogService,
      waterLogs as unknown as WaterLogService,
      streaks as unknown as ConsistencyService,
      achievements as unknown as AchievementService,
      trainingBlocks as unknown as TrainingBlockService,
      habits as unknown as HabitService,
    );
  });

  describe('today', () => {
    it('aggregates meal items into total consumed macros', async () => {
      prisma.meal.findMany.mockResolvedValue([
        makeMeal([makeItem({ kcal: 500, proteinG: 30, carbsG: 60, fatG: 15 })]),
        makeMeal([
          makeItem({ kcal: 300, proteinG: 20, carbsG: 40, fatG: 10 }),
          makeItem({ kcal: 200, proteinG: 10, carbsG: 25, fatG: 5 }),
        ]),
      ]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.nutrition.consumed).toEqual({
        kcal: 1000,
        proteinG: 60,
        carbsG: 125,
        fatG: 30,
      });
      expect(result.nutrition.mealsLogged).toBe(2);
    });

    it('flags onTrack=true when consumed kcal is within goal range', async () => {
      prisma.meal.findMany.mockResolvedValue([makeMeal([makeItem({ kcal: 2000 })])]);
      prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ kcalMin: 1800, kcalMax: 2200 }));
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.nutrition.onTrack).toBe(true);
    });

    it('flags onTrack=false when consumed kcal is outside goal range', async () => {
      prisma.meal.findMany.mockResolvedValue([makeMeal([makeItem({ kcal: 2500 })])]);
      prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ kcalMin: 1800, kcalMax: 2200 }));
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.nutrition.onTrack).toBe(false);
    });

    it('returns onTrack=null when user has no goals configured', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.nutrition.onTrack).toBeNull();
    });

    it('flags stepsGoalReached based on the daily target', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ dailyStepsTarget: 8000 }));
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 8500, logCount: 1, sources: ['MANUAL'] });

      const result = await service.today(ctx);

      expect(result.steps.today).toBe(8500);
      expect(result.steps.target).toBe(8000);
      expect(result.steps.goalReached).toBe(true);
      expect(result.steps.logged).toBe(true);
    });

    it('returns steps.goalReached=null and target=null when no step target is set', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ dailyStepsTarget: null }));
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 5000, logCount: 1, sources: ['MANUAL'] });

      const result = await service.today(ctx);

      expect(result.steps.target).toBeNull();
      expect(result.steps.goalReached).toBeNull();
    });

    it('marks completedToday=true when a workoutSession was completed today', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst
        .mockResolvedValueOnce(null) // sessionInProgress
        .mockResolvedValueOnce({ id: 's1', completedAt: new Date('2026-01-15T18:00:00Z') });
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.workout.completedToday).toBe(true);
      expect(result.workout.sessionInProgress).toBeNull();
    });

    it('exposes the in-progress session when one exists', async () => {
      const sessionInProgress = { id: 's-active', startedAt: new Date('2026-01-15T17:00:00Z') };
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst
        .mockResolvedValueOnce(sessionInProgress)
        .mockResolvedValueOnce(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.workout.sessionInProgress).toEqual(sessionInProgress);
    });

    it('preenche plannedToday com o plano do bloco de periodização ativo', async () => {
      // O campo era `null` fixo até a #145. Quem preenche é o bloco — e é por isso
      // que ele passa pelo `getActive`, que já devolve `null` para bloco vencido:
      // um card prometendo o treino de um mês atrás é pior que card nenhum.
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });
      trainingBlocks.getActive.mockResolvedValue({ planId: 'plan-1', planName: 'Push' });

      const result = await service.today(ctx);

      expect(result.workout.plannedToday).toEqual({ planId: 'plan-1', name: 'Push' });
      expect(trainingBlocks.getActive).toHaveBeenCalledWith(ctx);
    });

    it('mantém plannedToday nulo quando o bloco ativo periodiza treino livre', async () => {
      // Bloco sem plano não tem nome de treino para prometer; prometer o do bloco
      // mandaria a pessoa procurar uma tela que não existe.
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });
      trainingBlocks.getActive.mockResolvedValue({ planId: null, planName: null });

      const result = await service.today(ctx);

      expect(result.workout.plannedToday).toBeNull();
    });

    describe('nextPlan', () => {
      const plano = (id: string, name: string, lastCompletedAt?: string) => ({
        id,
        name,
        sessions: lastCompletedAt ? [{ completedAt: new Date(lastCompletedAt) }] : [],
        _count: { exercises: 6 },
      });

      beforeEach(() => {
        prisma.meal.findMany.mockResolvedValue([]);
        prisma.userGoals.findUnique.mockResolvedValue(null);
        prisma.workoutSession.findFirst.mockResolvedValue(null);
        weightLogs.getLatest.mockResolvedValue(null);
        stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });
      });

      it('sugere o plano seguinte ao último treinado quando não há bloco', async () => {
        // Antes o card dizia "Sem plano configurado" para quem tinha Push/Pull/Legs.
        prisma.workoutPlan.findMany.mockResolvedValue([
          plano('p1', 'Push', '2026-01-12T18:00:00Z'),
          plano('p2', 'Pull', '2026-01-14T18:00:00Z'),
          plano('p3', 'Legs', '2026-01-10T18:00:00Z'),
        ]);

        const result = await service.today(ctx);

        expect(result.workout.nextPlan).toEqual({
          planId: 'p3',
          name: 'Legs',
          source: 'ROTATION',
          exerciseCount: 6,
        });
        expect(prisma.workoutPlan.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { userId: 'user-A' } }),
        );
      });

      it('volta ao primeiro plano depois do último da rotação', async () => {
        prisma.workoutPlan.findMany.mockResolvedValue([
          plano('p1', 'Push', '2026-01-12T18:00:00Z'),
          plano('p2', 'Pull', '2026-01-14T18:00:00Z'),
        ]);

        const result = await service.today(ctx);

        expect(result.workout.nextPlan?.planId).toBe('p1');
      });

      it('sugere o primeiro plano de quem ainda não treinou nenhum', async () => {
        prisma.workoutPlan.findMany.mockResolvedValue([plano('p1', 'Push'), plano('p2', 'Pull')]);

        const result = await service.today(ctx);

        expect(result.workout.nextPlan).toEqual({
          planId: 'p1',
          name: 'Push',
          source: 'ROTATION',
          exerciseCount: 6,
        });
      });

      it('prefere o plano do bloco ativo à rotação', async () => {
        trainingBlocks.getActive.mockResolvedValue({ planId: 'p9', planName: 'Força' });
        prisma.workoutPlan.findMany.mockResolvedValue([plano('p1', 'Push')]);

        const result = await service.today(ctx);

        // O plano do bloco não está na lista de planos: sem contagem, em vez de inventar.
        expect(result.workout.nextPlan).toEqual({
          planId: 'p9',
          name: 'Força',
          source: 'BLOCK',
          exerciseCount: null,
        });
      });

      it('conta os exercícios do plano do bloco quando ele está entre os planos', async () => {
        trainingBlocks.getActive.mockResolvedValue({ planId: 'p1', planName: 'Push' });
        prisma.workoutPlan.findMany.mockResolvedValue([plano('p1', 'Push')]);

        const result = await service.today(ctx);

        expect(result.workout.nextPlan?.exerciseCount).toBe(6);
      });

      it('é nulo sem bloco e sem planos', async () => {
        const result = await service.today(ctx);

        expect(result.workout.nextPlan).toBeNull();
      });
    });

    it('mantém plannedToday nulo quando não há bloco ativo', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue(null);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.workout.plannedToday).toBeNull();
    });

    it('marks weight.loggedToday=true when the latest log is within today (UTC)', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue({
        weightKg: 80,
        loggedAt: new Date('2026-01-15T08:00:00Z'),
      });
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.weight.loggedToday).toBe(true);
      expect(result.weight.latest?.weightKg).toBe(80);
    });

    it('marks weight.loggedToday=false when the latest log is from a previous day', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findFirst.mockResolvedValue(null);
      weightLogs.getLatest.mockResolvedValue({
        weightKg: 80,
        loggedAt: new Date('2026-01-10T08:00:00Z'),
      });
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.today(ctx);

      expect(result.weight.loggedToday).toBe(false);
      expect(result.weight.latest?.weightKg).toBe(80);
    });

    describe('painel do Hoje (#373)', () => {
      beforeEach(() => {
        prisma.meal.findMany.mockResolvedValue([]);
        prisma.userGoals.findUnique.mockResolvedValue(null);
        prisma.workoutSession.findFirst.mockResolvedValue(null);
        weightLogs.getLatest.mockResolvedValue(null);
        stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });
      });

      it('conta as metas do dia, incluindo fibra e sódio das metas de nutriente', async () => {
        prisma.meal.findMany.mockResolvedValue([
          makeMeal([
            {
              ...makeItem({ kcal: 2000, proteinG: 71 }),
              nutrients: { fiber_g: 14, sodium_mg: 1240 },
            },
          ]),
        ]);
        prisma.userGoals.findUnique.mockResolvedValue({
          ...makeGoals(),
          proteinMinG: 120,
          proteinMaxG: 160,
          dailyWaterTargetMl: 2500,
        });
        prisma.nutrientTarget.findMany.mockResolvedValue([
          { nutrientKey: 'fiber_g', label: 'Fibra', unit: 'g', min: 25, max: null },
          { nutrientKey: 'sodium_mg', label: 'Sódio', unit: 'mg', min: null, max: 2000 },
        ]);

        const result = await service.today(ctx);

        expect(prisma.nutrientTarget.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { userId: 'user-A' } }),
        );
        // kcal em faixa e sódio abaixo do máximo; proteína, água, passos e fibra não.
        expect(result.dailyGoals).toMatchObject({ met: 2, total: 6 });
        expect(result.dailyGoals.items.find((g) => g.key === 'nutrient:fiber_g')).toMatchObject({
          current: 14,
          met: false,
        });
      });

      it('traz os avisos não lidos do sino, só de quem pediu', async () => {
        prisma.inboxNotice.count.mockResolvedValue(3);

        const result = await service.today(ctx);

        expect(result.inbox).toEqual({ unread: 3 });
        expect(prisma.inboxNotice.count).toHaveBeenCalledWith({
          where: { userId: 'user-A', readAt: null },
        });
      });

      it('plano recebido da equipe (#379): o mais recente no cartão, os outros no "Para fazer"', async () => {
        const oferta = (id: string, title: string, version: number, weeks: number | null) => ({
          id,
          author: { name: 'Helena Personal' },
          versions: [
            { id: `${id}-v`, title, version, schedule: weeks ? 'CALENDAR' : 'FLEXIBLE', weeks },
          ],
        });
        prisma.professionalLink.findMany.mockResolvedValue([
          { professionalId: 'helena', groupId: 'g1' },
        ]);
        prisma.planOffer.findMany.mockResolvedValue([
          oferta('o1', 'Inferior', 2, 4),
          oferta('o2', 'Push', 1, null),
        ]);

        const result = await service.today(ctx);

        expect(prisma.professionalLink.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { subjectUserId: 'user-A', revokedAt: null } }),
        );
        // Só as ofertas de quem ainda tem vínculo ativo, na comunidade em que enviou.
        expect(prisma.planOffer.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              userId: 'user-A',
              OR: [{ authorId: 'helena', groupId: 'g1' }],
            }),
          }),
        );
        expect(result.receivedPlan).toEqual({
          id: 'o1',
          title: 'Novo treino de Helena',
          subtitle: 'Inferior v2 · 4 semanas',
          fromName: 'Helena Personal',
          href: '/workout/offers/o1',
        });
        expect(result.todo).toEqual({
          count: 1,
          items: [
            {
              kind: 'plan_offer',
              id: 'o2',
              title: 'Push',
              subtitle: 'enviado por Helena · flexível',
              href: '/workout/offers/o2',
            },
          ],
        });
      });

      it('avaliação pedida (#383) vem primeiro no "Para fazer"; a registrada junto pede o aceite', async () => {
        prisma.assessmentRequest.findMany.mockResolvedValue([
          { id: 'r1', dueOn: '2026-11-15', requestedBy: { name: 'Helena Personal' } },
        ]);
        prisma.bodyAssessment.findMany.mockResolvedValue([
          { id: 'a1', takenOn: '2026-11-11', author: { name: 'Helena Personal' } },
        ]);

        const result = await service.today(ctx);

        // Só o pedido em aberto de comunidade em que a pessoa ainda está.
        expect(prisma.assessmentRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              userId: 'user-A',
              status: 'PENDING',
              group: { memberships: { some: { userId: 'user-A', status: 'ACTIVE' } } },
            },
          }),
        );
        expect(prisma.bodyAssessment.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { userId: 'user-A', confirmedAt: null } }),
        );
        expect(result.todo).toEqual({
          count: 2,
          items: [
            {
              kind: 'assessment',
              id: 'r1',
              title: 'Avaliação de novembro',
              subtitle: 'Solicitação de Helena · até 15 nov',
              href: '/progress/assessments/requests/r1',
            },
            {
              kind: 'assessment',
              id: 'a1',
              title: 'Confirmar avaliação',
              subtitle: 'registrada por Helena · 11 nov',
              href: '/progress/assessments/a1',
            },
          ],
        });
      });

      it('plano recebido sem vínculo ativo com quem enviou não aparece no Hoje', async () => {
        prisma.planOffer.findMany.mockResolvedValue([
          {
            id: 'o1',
            author: { name: 'Helena Personal' },
            versions: [
              { id: 'v', title: 'Inferior', version: 1, schedule: 'FLEXIBLE', weeks: null },
            ],
          },
        ]);

        const result = await service.today(ctx);

        expect(prisma.planOffer.findMany).not.toHaveBeenCalled();
        expect(result.receivedPlan).toBeNull();
        expect(result.todo).toEqual({ count: 0, items: [] });
      });

      it('"Para fazer", treino recebido e evento: contrato pronto, vazio até as issues deles', async () => {
        const result = await service.today(ctx);

        expect(result.todo).toEqual({ count: 0, items: [] });
        expect(result.receivedPlan).toBeNull();
        expect(result.nextEvent).toBeNull();
      });

      it('variação do peso em 30 dias: o último menos o primeiro da janela', async () => {
        weightLogs.getLatest.mockResolvedValue({
          id: 'w2',
          weightKg: 70.2,
          loggedAt: new Date('2026-01-15T08:00:00Z'),
        });
        prisma.weightLog.findFirst.mockResolvedValue({
          id: 'w1',
          weightKg: 72.7,
          loggedAt: new Date('2025-12-20T08:00:00Z'),
        });

        const result = await service.today(ctx);

        expect(result.weight.change30dKg).toBeCloseTo(-2.5);
        expect(prisma.weightLog.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({ userId: 'user-A' }),
            orderBy: { loggedAt: 'asc' },
          }),
        );
      });

      it('um registro só na janela não é variação', async () => {
        const unico = { id: 'w1', weightKg: 70.2, loggedAt: new Date('2026-01-15T08:00:00Z') };
        weightLogs.getLatest.mockResolvedValue(unico);
        prisma.weightLog.findFirst.mockResolvedValue(unico);

        const result = await service.today(ctx);

        expect(result.weight.change30dKg).toBeNull();
      });
    });

    describe('streaks e conquistas', () => {
      const baselineTodayMocks = () => {
        prisma.meal.findMany.mockResolvedValue([]);
        prisma.userGoals.findUnique.mockResolvedValue(null);
        prisma.workoutSession.findFirst.mockResolvedValue(null);
        weightLogs.getLatest.mockResolvedValue(null);
        stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });
      };

      it('entrega o resumo de sequências que o ConsistencyService calculou', async () => {
        baselineTodayMocks();
        streaks.streak.mockResolvedValue({
          ...RESUMO_DE_STREAK,
          activeDays: { ...STREAK_VAZIO, periodos: 12, faltasUsadas: 1, faltasPermitidas: 2 },
        });

        const result = await service.today(ctx);

        expect(result.streak.activeDays.periodos).toBe(12);
        expect(result.streak.activeDays.faltasUsadas).toBe(1);
      });

      it('não faz uma consulta por dia para calcular sequência', async () => {
        // O laço antigo chamava `meal.count` até 60 vezes e `workoutSession.count` até 12, dentro
        // do `today()`. Contar as chamadas aqui é o que impede o padrão de voltar por descuido.
        baselineTodayMocks();

        await service.today(ctx);

        expect(prisma.meal.count).not.toHaveBeenCalled();
        expect(prisma.workoutSession.count).not.toHaveBeenCalled();
        expect(stepLogs.getStepsForDate).toHaveBeenCalledTimes(1);
        expect(streaks.streak).toHaveBeenCalledTimes(1);
      });

      it('LÊ as conquistas sem desbloquear nada', async () => {
        // `GET /api/dashboard/today` e a tool `get_today_summary` (`readOnlyHint: true`) são
        // caminho de leitura. Avaliar aqui gravava até 7 linhas em `UserAchievement` numa
        // pergunta como "quanto comi hoje?" — a anotação passava a mentir e o GET deixava de
        // ser seguro. Quem desbloqueia é `refresh_achievements`, que se declara escrita.
        baselineTodayMocks();
        achievements.list.mockResolvedValue([
          {
            key: 'first_meal',
            title: 'Primeira refeição',
            description: '',
            unlockedAt: null,
            context: null,
          },
        ]);

        const result = await service.today(ctx);

        expect(achievements.evaluate).not.toHaveBeenCalled();
        expect(achievements.list).toHaveBeenCalledWith(ctx);
        expect(result.achievements).toHaveLength(1);
      });

      it('conquista que explode não derruba o dashboard', async () => {
        // Conquista é enfeite; dashboard é o produto. Sem este caso, um erro na leitura viraria
        // 500 na cara de quem só queria ver as calorias do dia.
        baselineTodayMocks();
        achievements.list.mockRejectedValue(new Error('banco fora do ar'));

        const result = await service.today(ctx);

        expect(result.achievements).toEqual([]);
        expect(result.nutrition.mealsLogged).toBe(0);
      });
    });
  });

  describe('week', () => {
    const stubWeek = () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findMany.mockResolvedValue([]);
      prisma.weightLog.findMany.mockResolvedValue([]);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });
    };

    it('computes weekStart (Monday) and weekEnd (Sunday) from today', async () => {
      stubWeek();

      const result = await service.week(ctx);

      expect(result.weekStart).toBe('2026-01-12');
      expect(result.weekEnd).toBe('2026-01-18');
    });

    it('computes avg kcal/protein and counts days within calorie goal range', async () => {
      prisma.meal.findMany.mockResolvedValue([
        makeMeal([makeItem({ kcal: 2000, proteinG: 100 })], new Date('2026-01-12T12:00:00Z')),
        makeMeal([makeItem({ kcal: 1500, proteinG: 80 })], new Date('2026-01-13T12:00:00Z')),
        makeMeal([makeItem({ kcal: 2500, proteinG: 120 })], new Date('2026-01-14T12:00:00Z')),
      ]);
      prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ kcalMin: 1800, kcalMax: 2200 }));
      prisma.workoutSession.findMany.mockResolvedValue([]);
      prisma.weightLog.findMany.mockResolvedValue([]);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.week(ctx);

      expect(result.nutrition.avgKcal).toBeCloseTo(2000);
      expect(result.nutrition.avgProteinG).toBeCloseTo(100);
      expect(result.nutrition.daysOnTrack).toBe(1);
    });

    it('separates cardio and strength volume by exercise.muscleGroup', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findMany.mockResolvedValue([
        {
          id: 's1',
          startedAt: new Date('2026-01-13T09:00:00Z'),
          plan: { name: 'Push A' },
          sets: [
            {
              weightKg: 100,
              reps: 5,
              durationSeconds: null,
              distanceMeters: null,
              exercise: { muscleGroup: 'chest' },
            },
            {
              weightKg: 80,
              reps: 8,
              durationSeconds: null,
              distanceMeters: null,
              exercise: { muscleGroup: 'shoulders' },
            },
          ],
        },
        {
          id: 's2',
          startedAt: new Date('2026-01-14T09:00:00Z'),
          plan: { name: '5K Run' },
          sets: [
            {
              weightKg: null,
              reps: null,
              durationSeconds: 1800,
              distanceMeters: 5000,
              exercise: { muscleGroup: 'cardio' },
            },
          ],
        },
      ]);
      prisma.weightLog.findMany.mockResolvedValue([]);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.week(ctx);

      expect(result.workouts.completed).toBe(2);
      const strengthSession = result.workouts.sessions.find((s) => s.planName === 'Push A');
      expect(strengthSession?.volumeKg).toBe(1140);
      expect(result.cardio.sessionCount).toBe(1);
      expect(result.cardio.totalDurationSeconds).toBe(1800);
      expect(result.cardio.totalDistanceMeters).toBe(5000);
    });

    it('sums step totals across the 7-day window and counts goal-hit days', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ dailyStepsTarget: 8000 }));
      prisma.workoutSession.findMany.mockResolvedValue([]);
      prisma.weightLog.findMany.mockResolvedValue([]);
      stepLogs.getStepsForDate
        .mockResolvedValueOnce({ steps: 9000, logCount: 1, sources: [] })
        .mockResolvedValueOnce({ steps: 6000, logCount: 1, sources: [] })
        .mockResolvedValueOnce({ steps: 10000, logCount: 1, sources: [] })
        .mockResolvedValueOnce({ steps: 8000, logCount: 1, sources: [] })
        .mockResolvedValueOnce({ steps: 4000, logCount: 1, sources: [] })
        .mockResolvedValueOnce({ steps: 8500, logCount: 1, sources: [] })
        .mockResolvedValueOnce({ steps: 5000, logCount: 1, sources: [] });

      const result = await service.week(ctx);

      expect(result.steps.totalSteps).toBe(50500);
      expect(result.steps.avgDaily).toBeCloseTo(50500 / 7);
      expect(result.steps.daysWithGoalReached).toBe(4);
      expect(result.steps.target).toBe(8000);
    });

    it('computes weight delta as currentKg − startKg over the week', async () => {
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.userGoals.findUnique.mockResolvedValue(null);
      prisma.workoutSession.findMany.mockResolvedValue([]);
      prisma.weightLog.findMany.mockResolvedValue([
        { weightKg: 80, loggedAt: new Date('2026-01-12T08:00:00Z') },
        { weightKg: 79.2, loggedAt: new Date('2026-01-18T08:00:00Z') },
      ]);
      stepLogs.getStepsForDate.mockResolvedValue({ steps: 0, logCount: 0, sources: [] });

      const result = await service.week(ctx);

      expect(result.weight.startKg).toBe(80);
      expect(result.weight.currentKg).toBe(79.2);
      expect(result.weight.deltaKg).toBeCloseTo(-0.8);
    });

    it('returns null weight delta when there are no weight logs in the window', async () => {
      stubWeek();

      const result = await service.week(ctx);

      expect(result.weight.startKg).toBeNull();
      expect(result.weight.currentKg).toBeNull();
      expect(result.weight.deltaKg).toBeNull();
    });

    describe('cards do Instagram (#392)', () => {
      it('devolve as calorias por dia, a faixa, as refeições e o alimento mais repetido', async () => {
        stubWeek();
        prisma.meal.findMany.mockImplementation(async (args: { include?: unknown }) =>
          args.include
            ? [
                makeMeal(
                  [makeItem({ kcal: 1200 }), { ...makeItem({ kcal: 300 }), foodName: 'Ovo' }],
                  new Date('2026-01-12T08:00:00Z'),
                ),
                makeMeal(
                  [{ ...makeItem({ kcal: 800 }), foodName: 'Ovo' }],
                  new Date('2026-01-13T12:00:00Z'),
                ),
              ]
            : [],
        );
        prisma.userGoals.findUnique.mockResolvedValue(makeGoals({ kcalMin: 1800, kcalMax: 2200 }));

        const result = await service.week(ctx);

        expect(result.nutrition.kcalRange).toEqual({ min: 1800, max: 2200 });
        expect(result.nutrition.byDay).toHaveLength(7);
        expect(result.nutrition.byDay[0]).toEqual({ date: '2026-01-12', kcal: 1500 });
        expect(result.nutrition.byDay[1]).toEqual({ date: '2026-01-13', kcal: 800 });
        expect(result.nutrition.byDay[2]).toEqual({ date: '2026-01-14', kcal: 0 });
        expect(result.nutrition.mealsLogged).toBe(2);
        expect(result.nutrition.topFood).toBe('Ovo');
      });

      it('sem metas, a faixa é nula e sem refeição não há alimento mais repetido', async () => {
        stubWeek();

        const result = await service.week(ctx);

        expect(result.nutrition.kcalRange).toBeNull();
        expect(result.nutrition.topFood).toBeNull();
        expect(result.nutrition.mealsLogged).toBe(0);
      });

      it('devolve a média de água por dia da semana que já chegou', async () => {
        stubWeek();
        // Hoje é quinta (15): segunda a quinta contam, sexta a domingo não.
        waterLogs.getForDate.mockImplementation(async (d: string) => ({
          date: d,
          totalMl: d <= '2026-01-15' ? 2000 : 9999,
          logCount: 1,
        }));

        const result = await service.week(ctx);

        expect(result.water.avgDailyMl).toBe(2000);
      });

      it('cada sessão traz a duração e se foi só cardio', async () => {
        stubWeek();
        prisma.workoutSession.findMany.mockResolvedValue([
          {
            id: 's1',
            startedAt: new Date('2026-01-13T09:00:00Z'),
            completedAt: new Date('2026-01-13T09:50:00Z'),
            plan: { name: 'Legs' },
            sets: [
              {
                weightKg: 100,
                reps: 5,
                durationSeconds: null,
                distanceMeters: null,
                exercise: { muscleGroup: 'quads' },
              },
            ],
          },
          {
            id: 's2',
            startedAt: new Date('2026-01-14T09:00:00Z'),
            completedAt: new Date('2026-01-14T09:30:00Z'),
            plan: null,
            planName: 'Esteira',
            sets: [
              {
                weightKg: null,
                reps: null,
                durationSeconds: 1800,
                distanceMeters: 5000,
                exercise: { muscleGroup: 'cardio' },
              },
            ],
          },
        ]);

        const result = await service.week(ctx);

        expect(result.workouts.sessions).toEqual([
          expect.objectContaining({ date: '2026-01-13', durationSeconds: 3000, cardioOnly: false }),
          expect.objectContaining({
            date: '2026-01-14',
            planName: 'Esteira',
            durationSeconds: 1800,
            cardioOnly: true,
          }),
        ]);
      });
    });

    it('filters meals/sessions/weight queries by userId (isolation boundary)', async () => {
      stubWeek();

      await service.week(ctx);

      expect(prisma.meal.findMany.mock.calls[0][0].where.userId).toBe('user-A');
      expect(prisma.workoutSession.findMany.mock.calls[0][0].where.userId).toBe('user-A');
      expect(prisma.weightLog.findMany.mock.calls[0][0].where.userId).toBe('user-A');
    });
  });
});
