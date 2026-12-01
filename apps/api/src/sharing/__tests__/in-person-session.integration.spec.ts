import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import type { NotificationService } from '../../notifications/notification.service';
import { WorkoutSessionService } from '../../workout/workout-session.service';
import { AccessAuditService } from '../access-audit.service';
import { InPersonSessionService } from '../in-person-session.service';
import { InPersonCleanupJob } from '../in-person-cleanup.job';
import { ProfessionalAccessService } from '../professional-access.service';

/**
 * Sessão presencial (#414, Pn-32 a 32e): a equipe conduz e registra o treino da
 * aluna, mas nada entra no histórico dela sem o aceite daquela sessão.
 */
describe('sessão presencial (#414)', () => {
  const prisma = new PrismaService();
  const notify = jest.fn();
  const notifications = { notify } as unknown as NotificationService;
  const access = new ProfessionalAccessService(prisma, new AccessAuditService(prisma));
  const service = new InPersonSessionService(prisma, access, notifications);
  const sessions = new WorkoutSessionService(prisma);
  const stamp = `t414-${Date.now()}`;
  const u: Record<string, string> = {};
  const m: Record<string, string> = {};
  const criados: string[] = [];
  let g = '';
  let planoDaAna = '';
  let planoDaBia = '';
  let legPress = 0;
  let stiff = 0;
  let outro = 0;

  beforeAll(async () => {
    let n = 0;
    for (const k of ['dono', 'Helena', 'Paulo', 'Ana Dias', 'Bia', 'Nutri']) {
      n += 1;
      const user = await prisma.user.create({
        data: { logtoSub: `${stamp}-${n}`, email: `${stamp}-${n}@t.local`, name: k },
      });
      criados.push(user.id);
      u[k.split(' ')[0]!.toLowerCase()] = user.id;
    }
    g = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'T414', slug: `${stamp}-g`, ownerId: u.dono! },
      })
    ).id;
    await prisma.groupMembership.createMany({
      data: [
        { groupId: g, userId: u.dono!, role: 'OWNER', status: 'ACTIVE' },
        { groupId: g, userId: u.helena!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId: g, userId: u.paulo!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        {
          groupId: g,
          userId: u.nutri!,
          role: 'PROFESSIONAL',
          status: 'ACTIVE',
          specialty: 'NUTRITION',
        },
        { groupId: g, userId: u.ana!, role: 'MEMBER', status: 'ACTIVE' },
        { groupId: g, userId: u.bia!, role: 'MEMBER', status: 'ACTIVE' },
      ],
    });
    for (const k of ['ana', 'bia']) {
      m[k] = (
        await prisma.groupMembership.findUniqueOrThrow({
          where: { groupId_userId: { groupId: g, userId: u[k]! } },
        })
      ).id;
    }
    // A Ana libera Treino para a Helena (e para a nutricionista, que não lê treino
    // pela especialidade). A Bia libera só Hábitos. O Paulo não acompanha ninguém.
    await prisma.professionalLink.createMany({
      data: [
        { subjectUserId: u.ana!, professionalId: u.helena!, groupId: g, scopes: ['WORKOUT'] },
        { subjectUserId: u.ana!, professionalId: u.nutri!, groupId: g, scopes: ['WORKOUT'] },
        { subjectUserId: u.bia!, professionalId: u.helena!, groupId: g, scopes: ['HABITS'] },
      ],
    });
    const ex = async (name: string) =>
      (
        await prisma.exercise.create({
          data: { name: `${name} ${stamp}`, muscleGroup: 'pernas' },
        })
      ).id;
    legPress = await ex('Leg press 45°');
    stiff = await ex('Stiff');
    outro = await ex('Supino');
    const plano = async (userId: string) =>
      (
        await prisma.workoutPlan.create({
          data: {
            userId,
            name: 'Inferior v2',
            exercises: {
              create: [
                {
                  exerciseId: legPress,
                  order: 0,
                  targetSets: 3,
                  targetReps: '10-12',
                  restSeconds: 90,
                },
                { exerciseId: stiff, order: 1, targetSets: 3, targetReps: '10' },
              ],
            },
          },
        })
      ).id;
    planoDaAna = await plano(u.ana!);
    planoDaBia = await plano(u.bia!);
    // Uma sessão do plano já feita pela Ana: esta é a "sessão 2".
    await prisma.workoutSession.create({
      data: {
        userId: u.ana!,
        planId: planoDaAna,
        fromPlan: true,
        planName: 'Inferior v2',
        startedAt: new Date(Date.now() - 3 * 86_400_000),
        completedAt: new Date(Date.now() - 3 * 86_400_000 + 3_600_000),
        sets: { create: [{ exerciseId: legPress, setNumber: 1, weightKg: 130, reps: 12 }] },
      },
    });
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: g } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.exercise.deleteMany({ where: { id: { in: [legPress, stiff, outro] } } });
    await prisma.$disconnect();
  });

  const historicoDaAna = async () =>
    prisma.workoutSession.count({ where: { userId: u.ana!, recordedByUserId: { not: null } } });

  it('só quem tem vínculo com Treino começa; o resto recebe a mesma recusa', async () => {
    await expect(service.start(u.paulo!, m.ana!, { planId: planoDaAna })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.start(u.bia!, m.ana!, { planId: planoDaAna })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.start(u.nutri!, m.ana!, { planId: planoDaAna })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    // A Bia só libera Hábitos para a Helena.
    await expect(service.start(u.helena!, m.bia!, { planId: planoDaBia })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    // O plano tem de ser da aluna da URL: o da Bia não abre pela ficha da Ana.
    await expect(service.start(u.helena!, m.ana!, { planId: planoDaBia })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await prisma.inPersonSession.count({ where: { groupId: g } })).toBe(0);
  });

  it('a Helena conduz antes do aceite, mas nada entra no histórico da Ana sem ele', async () => {
    notify.mockClear();
    const s = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    expect(s).toMatchObject({ status: 'PENDING', planName: 'Inferior v2', sessionNumber: 2 });
    expect(s.exercises.map((e) => e.exerciseId)).toEqual([legPress, stiff]);
    expect(notify).toHaveBeenCalledWith(
      [u.ana!],
      expect.objectContaining({
        body: 'Helena quer registrar esta sessão na sua conta.',
        url: `/in-person/${s.id}`,
      }),
    );
    // Começar de novo devolve a mesma sessão, sem outro aviso.
    notify.mockClear();
    expect((await service.start(u.helena!, m.ana!, { planId: planoDaAna })).id).toBe(s.id);
    expect(notify).not.toHaveBeenCalled();

    await service.saveSet(u.helena!, m.ana!, s.id, {
      key: 'a1',
      exerciseId: legPress,
      weightKg: 140,
      reps: 12,
    });
    // Exercício fora da sessão do plano não entra.
    await expect(
      service.saveSet(u.helena!, m.ana!, s.id, {
        key: 'x',
        exerciseId: outro,
        weightKg: 1,
        reps: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    // Outro profissional não mexe na sessão da Helena.
    await expect(
      service.saveSet(u.paulo!, m.ana!, s.id, {
        key: 'p',
        exerciseId: legPress,
        weightKg: 1,
        reps: 1,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(service.finish(u.helena!, m.ana!, s.id, {})).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(await historicoDaAna()).toBe(0);
  });

  it('só a Ana aceita o próprio pedido; com o aceite, salvar grava no histórico dela com a autoria', async () => {
    const [pedido] = await service.pendingForStudent(u.ana!);
    expect(pedido).toMatchObject({ professionalName: 'Helena', planName: 'Inferior v2' });
    expect(await service.pendingForStudent(u.bia!)).toEqual([]);
    await expect(service.accept(u.bia!, pedido!.id)).rejects.toBeInstanceOf(NotFoundException);

    await service.accept(u.ana!, pedido!.id);
    await service.saveSet(u.helena!, m.ana!, pedido!.id, {
      key: 'a2',
      exerciseId: stiff,
      weightKg: 40,
      reps: 10,
    });
    const fim = await service.finish(u.helena!, m.ana!, pedido!.id, {
      note: 'Ótima descida no leg.',
    });
    expect(fim).toMatchObject({ exercises: 2, sets: 2 });
    expect(fim.records.map((r) => r.exerciseId)).toEqual([legPress]);

    const salva = await sessions.findById(u.ana!, fim.workoutSessionId);
    expect(salva).toMatchObject({
      recordedByUserId: u.helena!,
      recordedBy: { name: 'Helena' },
      planName: 'Inferior v2',
    });
    expect(salva.inPersonConfirmedAt).not.toBeNull();
    expect(salva.feedback.map((f) => f.body)).toEqual(['Ótima descida no leg.']);
    const hist = await sessions.history(u.ana!, {});
    expect(hist.items[0]).toMatchObject({ id: fim.workoutSessionId, recordedByName: 'Helena' });

    // Começo e salvamento ficam na trilha que a Ana vê em "Quem olhou meus dados".
    const trilha = await prisma.professionalAccessLog.findMany({
      where: { subjectUserId: u.ana!, professionalId: u.helena!, denied: false },
      select: { action: true },
    });
    expect(trilha.map((t) => t.action)).toEqual(
      expect.arrayContaining(['in_person_start', 'in_person_set', 'in_person_save']),
    );
    // Salvar de novo não duplica.
    await expect(service.finish(u.helena!, m.ana!, pedido!.id, {})).rejects.toBeInstanceOf(
      ConflictException,
    );
    // A sessão é da Ana como qualquer outra: ela apaga.
    await sessions.delete(u.ana!, fim.workoutSessionId);
    expect(await historicoDaAna()).toBe(0);
  });

  it('recusar apaga o rascunho, e o pedido vencido não aceita mais', async () => {
    const s = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    await service.saveSet(u.helena!, m.ana!, s.id, {
      key: 'b1',
      exerciseId: legPress,
      weightKg: 100,
      reps: 8,
    });
    await service.decline(u.ana!, s.id);
    const recusada = await prisma.inPersonSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(recusada.status).toBe('DECLINED');
    expect(recusada.draft).toEqual({});
    await expect(service.finish(u.helena!, m.ana!, s.id, {})).rejects.toBeInstanceOf(
      ConflictException,
    );

    const v = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    await prisma.inPersonSession.update({
      where: { id: v.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(service.accept(u.ana!, v.id)).rejects.toBeInstanceOf(ConflictException);
    expect(await service.pendingForStudent(u.ana!)).toEqual([]);
    expect(await historicoDaAna()).toBe(0);
  });

  it('o vínculo revogado corta a sessão mesmo depois do aceite', async () => {
    const s = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    await service.accept(u.ana!, s.id);
    await service.saveSet(u.helena!, m.ana!, s.id, {
      key: 'c1',
      exerciseId: legPress,
      weightKg: 100,
      reps: 8,
    });
    await prisma.professionalLink.updateMany({
      where: { subjectUserId: u.ana!, professionalId: u.helena! },
      data: { revokedAt: new Date() },
    });
    await expect(service.finish(u.helena!, m.ana!, s.id, {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await historicoDaAna()).toBe(0);
    // Religa para os testes seguintes.
    await prisma.professionalLink.updateMany({
      where: { subjectUserId: u.ana!, professionalId: u.helena! },
      data: { revokedAt: null },
    });
    await prisma.inPersonSession.updateMany({
      where: { id: s.id },
      data: { status: 'CANCELED', draft: {} },
    });
  });

  it('recusar no meio de um "salvar série" não pode devolver o rascunho ao banco', async () => {
    const s = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    const svc = service as unknown as {
      ownActive: (...a: unknown[]) => Promise<unknown>;
    };
    const original = svc.ownActive.bind(service);
    // A Ana recusa entre a leitura e a escrita do "salvar série".
    svc.ownActive = async (...a: unknown[]) => {
      const row = await original(...a);
      await service.decline(u.ana!, s.id);
      return row;
    };
    await service
      .saveSet(u.helena!, m.ana!, s.id, {
        key: 'r1',
        exerciseId: legPress,
        weightKg: 140,
        reps: 10,
      })
      .catch(() => undefined);
    svc.ownActive = original;
    const row = await prisma.inPersonSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.status).toBe('DECLINED');
    // "Recusar apaga o rascunho": a série da Ana não pode ficar guardada.
    expect(row.draft).toEqual({});
  });

  it('rascunho com mais de 24 h não fica legível nem guardado', async () => {
    const t0 = new Date();
    service.clock = () => t0;
    const s = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    await service.saveSet(u.helena!, m.ana!, s.id, {
      key: 'v1',
      exerciseId: legPress,
      weightKg: 150,
      reps: 8,
    });
    service.clock = () => new Date(t0.getTime() + 25 * 3_600_000);
    const visto = await service.get(u.helena!, m.ana!, s.id).catch(() => null);
    expect(visto?.sets ?? []).toEqual([]);
    const row = await prisma.inPersonSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.draft).toEqual({});
    service.clock = () => new Date();
  });

  it('a limpeza do rascunho vencido roda sem ninguém abrir o app', async () => {
    const t0 = new Date();
    service.clock = () => t0;
    const s = await service.start(u.helena!, m.ana!, { planId: planoDaAna });
    await service.saveSet(u.helena!, m.ana!, s.id, {
      key: 'j1',
      exerciseId: legPress,
      weightKg: 150,
      reps: 8,
    });
    service.clock = () => new Date();
    await new InPersonCleanupJob(service).run(new Date(t0.getTime() + 25 * 3_600_000));
    const row = await prisma.inPersonSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(row).toMatchObject({ status: 'CANCELED', draft: {} });
  });
});
