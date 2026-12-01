import { PrismaService } from '../../common/prisma.service';
import { HabitService } from '../../habits/habit.service';
import { AchievementService } from '../achievement.service';
import { ConsistencyService } from '../consistency.service';
import { DashboardService } from '../dashboard.service';
import { StepLogService } from '../step-log.service';
import { WaterLogService } from '../water-log.service';
import { WeightLogService } from '../weight-log.service';

/**
 * "Sua semana" (#390, Al-S1) no Postgres real: a semana no fuso da pessoa, a
 * comparação com a anterior, a navegação para trás e a sequência até o fim da
 * semana. Só frequência no resumo.
 */
describe('Sua semana (integração)', () => {
  const prisma = new PrismaService();
  const consistency = new ConsistencyService(prisma);
  const habits = new HabitService(prisma);
  const dashboard = new DashboardService(
    prisma,
    new StepLogService(prisma),
    new WeightLogService(prisma),
    new WaterLogService(prisma),
    consistency,
    new AchievementService(prisma, consistency),
    { getActive: async () => null } as never,
    habits,
  );
  const TZ = 'America/Sao_Paulo';
  const stamp = `sua-semana-${Date.now()}`;
  let userId = '';
  // Quinta, 03/12/2026, 10h em São Paulo. Semana de 30/11 a 06/12.
  const now = new Date(Date.UTC(2026, 11, 3, 13));
  const treino = (y: number, m: number, d: number, h = 12) => ({
    userId,
    startedAt: new Date(Date.UTC(y, m, d, h)),
    completedAt: new Date(Date.UTC(y, m, d, h + 1)),
  });

  beforeAll(async () => {
    userId = (
      await prisma.user.create({
        data: { logtoSub: stamp, email: `${stamp}@test.local`, name: 'Ana', timezone: TZ },
      })
    ).id;
    await prisma.workoutSession.createMany({
      data: [
        treino(2026, 10, 26), // semana anterior
        treino(2026, 10, 30),
        treino(2026, 11, 1),
        treino(2026, 11, 2),
        // Termina às 23h de quarta em São Paulo, já quinta em UTC: conta na quarta.
        treino(2026, 11, 3, 1),
      ],
    });
    const h = await habits.create(
      { userId, timezone: TZ },
      { name: 'Ler', kind: 'BOOLEAN', frequency: 'DAILY' },
    );
    await prisma.habitLog.create({ data: { habitId: h.id, userId, date: '2026-12-01', value: 1 } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('a semana de hoje: dias ativos, comparação, sequência e dias futuros', async () => {
    const w = await dashboard.week({ userId, timezone: TZ }, now);
    expect(w).toMatchObject({
      weekStart: '2026-11-30',
      weekEnd: '2026-12-06',
      isCurrent: true,
      activeDays: 3,
      previous: { weekStart: '2026-11-23', activeDays: 1, workouts: 1 },
      workouts: { completed: 4 },
    });
    expect(w.days.map((d) => [d.date.slice(8), d.active, d.future])).toEqual([
      ['30', true, false],
      ['01', true, false],
      ['02', true, false],
      ['03', false, false],
      ['04', false, true],
      ['05', false, true],
      ['06', false, true],
    ]);
    expect(w.days[1]!.habit).toBe(true);
    // Hoje sem registro não quebra a sequência: segunda, terça e quarta.
    expect(w.streak).toBe(3);
    expect(w.summary).toBe('3 dias ativos, 2 a mais que na semana passada.');
  });

  it('anda para trás pela data, e semana futura vira a atual', async () => {
    const antes = await dashboard.week({ userId, timezone: TZ }, now, '2026-11-25');
    expect(antes).toMatchObject({ weekStart: '2026-11-23', isCurrent: false, activeDays: 1 });
    expect(antes.days.every((d) => !d.future)).toBe(true);
    const futura = await dashboard.week({ userId, timezone: TZ }, now, '2027-01-10');
    expect(futura).toMatchObject({ weekStart: '2026-11-30', isCurrent: true });
  });
});
