import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma.service';
import { ProgramService } from '../../billing/program.service';
import { DailyAdherenceService } from '../../nutrition/daily-adherence.service';
import { MealService } from '../../nutrition/meal.service';
import { NutritionPlanService } from '../../nutrition/nutrition-plan.service';
import type { NotificationService } from '../../notifications/notification.service';
import { ExerciseService } from '../../workout/exercise.service';
import { WorkoutPlanService } from '../../workout/workout-plan.service';
import { AccessAuditService } from '../access-audit.service';
import type { MediaService } from '../../storage/media.service';
import { AutomationService } from '../automation.service';
import { CheckinService } from '../checkin.service';
import { PlanMaterializerService } from '../plan-materializer.service';
import { PlanOfferService } from '../plan-offer.service';
import { PlanSendService } from '../plan-send.service';
import { buildPlanSnapshot, PLAN_SNAPSHOT_VERSION } from '../plan-snapshot';
import { ProfessionalAccessService } from '../professional-access.service';
import { QuestionnaireService } from '../questionnaire.service';
import { SharedWithService } from '../shared-with.service';

/**
 * Automações (#409), no Postgres real. O roteiro é o critério de pronto: o
 * Bruno cria "entrou pelo link QR · recepção → enviar o plano Iniciante da
 * Helena"; a Ana entra pelo QR e recebe a oferta uma vez só, mesmo com duas
 * instâncias rodando a passada juntas; pausada, a regra mostra quem pausou e
 * não roda. Mais a falha isolada (sem vínculo, sem assento), a demo, a
 * execução interrompida, compra, fim de programa e o check-in pelo QR (#390).
 */
describe('automações (#409, banco real)', () => {
  const prisma = new PrismaService();
  const notifications = {
    notify: jest.fn(),
    notifyGrouped: jest.fn(),
  } as unknown as NotificationService;
  const plans = new WorkoutPlanService(prisma);
  const offers = new PlanOfferService(
    prisma,
    new PlanMaterializerService(prisma, new ExerciseService(prisma)),
    notifications,
    plans,
  );
  const audit = new AccessAuditService(prisma);
  const planSend = new PlanSendService(
    prisma,
    offers,
    new NutritionPlanService(
      prisma,
      new MealService(prisma),
      new DailyAdherenceService(prisma),
      new SharedWithService(prisma),
    ),
    notifications,
    new ProfessionalAccessService(prisma, audit),
  );
  const questionnaires = new QuestionnaireService(prisma, audit, notifications);
  const programs = new ProgramService(prisma, {} as ConfigService, null);
  const service = new AutomationService(prisma, planSend, questionnaires, programs);
  // A segunda instância da API: mesmo banco, outro processo.
  const outraInstancia = new AutomationService(prisma, planSend, questionnaires, programs);

  const stamp = `auto-${Date.now()}`;
  const criados: string[] = [];
  const grupos: string[] = [];
  let n = 0;
  const u: Record<string, string> = {};
  let g = '';
  let outro = '';
  let demo = '';
  let qrId = '';
  let instaId = '';
  let outroConviteId = '';
  let templateId = '';
  let questionarioHelena = '';
  let programaId = '';
  let poolId = '';

  async function pessoa(k: string) {
    n += 1;
    const user = await prisma.user.create({
      data: {
        logtoSub: `${stamp}-${n}`,
        email: `${stamp}-${n}@test.local`,
        name: `${k[0]!.toUpperCase()}${k.slice(1)} Silva`,
        timezone: 'America/Sao_Paulo',
      },
    });
    criados.push(user.id);
    u[k] = user.id;
  }

  /** A pessoa entra na comunidade agora, pelo convite, e libera o Bruno. */
  async function entra(
    k: string,
    groupId: string,
    inviteId: string | null,
    linkTo: string[] = ['bruno'],
  ) {
    const m = await prisma.groupMembership.create({
      data: {
        groupId,
        userId: u[k]!,
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: new Date(),
        joinedViaInviteId: inviteId,
      },
    });
    if (linkTo.length) {
      await prisma.professionalLink.createMany({
        data: linkTo.map((p) => ({
          subjectUserId: u[k]!,
          professionalId: u[p]!,
          groupId,
          scopes: ['WORKOUT' as const],
        })),
      });
    }
    return m.id;
  }

  const ofertasDe = (k: string) =>
    prisma.planOffer.count({ where: { userId: u[k]!, groupId: g, sourceTemplateId: templateId } });

  beforeAll(async () => {
    await prisma.$connect();
    for (const k of [
      'bruno',
      'helena',
      'carlos',
      'ana',
      'carla',
      'diego',
      'eva',
      'fabio',
      'gil',
      'hugo',
      'iris',
      'jonas',
      'dona',
      'alheio',
      'kiko',
      'lia',
      'mara',
    ])
      await pessoa(k);
    const mk = async (name: string, ownerId: string, isDemo = false) => {
      const grp = await prisma.group.create({
        data: {
          type: 'SPONSORED',
          name,
          slug: `${stamp}-${name.toLowerCase().replace(/\W/g, '')}`,
          ownerId,
          ...(isDemo ? { isDemo: true, demoOwnerId: ownerId } : {}),
        },
      });
      grupos.push(grp.id);
      return grp.id;
    };
    g = await mk('Academia Demo', u.bruno!);
    outro = await mk('Outra Academia', u.alheio!);
    demo = await mk('Demonstração', u.dona!, true);
    await prisma.groupMembership.createMany({
      data: [
        { groupId: g, userId: u.bruno!, role: 'OWNER', status: 'ACTIVE' },
        { groupId: g, userId: u.helena!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId: g, userId: u.carlos!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId: outro, userId: u.alheio!, role: 'OWNER', status: 'ACTIVE' },
        { groupId: demo, userId: u.dona!, role: 'OWNER', status: 'ACTIVE' },
      ],
    });
    const convite = async (groupId: string, label: string) =>
      (
        await prisma.groupInvite.create({
          data: { groupId, tokenHash: `${stamp}-${label}`, role: 'MEMBER', label, origin: 'QR' },
        })
      ).id;
    qrId = await convite(g, 'QR · recepção');
    instaId = await convite(g, 'Instagram');
    outroConviteId = await convite(outro, 'QR · outra');

    const catalogo = await prisma.exercise.findFirstOrThrow({
      where: { createdByUserId: null, groupOwned: false },
      select: { id: true },
    });
    const doHelena = await prisma.workoutPlan.create({
      data: {
        userId: u.helena!,
        name: 'Iniciante',
        exercises: {
          create: [{ exerciseId: catalogo.id, order: 0, targetSets: 3, targetReps: '10' }],
        },
      },
    });
    const snapshot = buildPlanSnapshot(await plans.findById(u.helena!, doHelena.id));
    templateId = (
      await prisma.groupPlanTemplate.create({
        data: {
          groupId: g,
          authorId: u.helena!,
          kind: 'WORKOUT',
          title: 'Iniciante da Helena',
          snapshot: snapshot as object,
          snapshotVersion: PLAN_SNAPSHOT_VERSION,
        },
      })
    ).id;
    questionarioHelena = (await questionnaires.create(u.helena!, g, { templateKey: 'par-q' })).id;

    poolId = (
      await prisma.groupSeatPool.create({
        data: { groupId: g, seats: 10, unitPriceCents: 1490, status: 'ACTIVE' },
      })
    ).id;
    programaId = (
      await prisma.groupProgram.create({
        data: {
          groupId: g,
          poolId,
          name: 'Verão 21',
          kind: 'CLASS',
          seats: 1,
          startsAt: new Date(Date.now() - 86_400_000),
          endsAt: new Date(Date.now() + 30 * 86_400_000),
          unitPriceCents: 1490,
          amountCents: 1490,
          chargeStatus: 'ACTIVE',
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: grupos } } });
    await prisma.workoutPlan.deleteMany({ where: { userId: { in: criados } } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  let regraQr = '';

  it('critério de pronto: entra pelo QR, recebe o plano uma vez, mesmo com duas instâncias', async () => {
    const regra = await service.create(u.bruno!, g, {
      trigger: 'JOINED_VIA_INVITE',
      triggerParams: { inviteId: qrId },
      action: 'SEND_PLAN',
      actionParams: { templateId },
    });
    regraQr = regra.id;
    expect(regra).toMatchObject({
      triggerTarget: { name: 'QR · recepção' },
      actionTarget: { name: 'Iniciante da Helena' },
      enabled: true,
      runCount: 0,
    });

    await entra('ana', g, qrId);
    await entra('carla', g, instaId); // outro link: não dispara
    const [a, b] = await Promise.all([service.sweep(), outraInstancia.sweep()]);
    expect(a + b).toBe(1);
    await service.sweep();
    expect(await ofertasDe('ana')).toBe(1);
    expect(await ofertasDe('carla')).toBe(0);
    const [view] = (await service.list(u.bruno!, g)).filter((r) => r.id === regraQr);
    expect(view!.runCount).toBe(1);
    const run = await prisma.automationRun.findFirstOrThrow({ where: { automationId: regraQr } });
    expect(run).toMatchObject({ status: 'DONE', eventKey: 'joined' });
    expect(run.resultRef).toBeTruthy();
  });

  it('pausada: mostra quem pausou e quando, não roda, e ao retomar o que entrou na pausa fica de fora', async () => {
    const pausada = await service.pause(u.bruno!, g, regraQr);
    expect(pausada.enabled).toBe(false);
    expect(pausada.pausedBy).toEqual({ name: 'Bruno Silva' });
    expect(pausada.pausedAt).toBeTruthy();

    await entra('diego', g, qrId);
    await service.sweep();
    expect(await ofertasDe('diego')).toBe(0);

    const retomada = await service.resume(u.bruno!, g, regraQr);
    expect(retomada).toMatchObject({ enabled: true, pausedBy: null, pausedAt: null });
    await service.sweep();
    expect(await ofertasDe('diego')).toBe(0);

    await entra('eva', g, qrId);
    await service.sweep();
    expect(await ofertasDe('eva')).toBe(1);
    const [view] = (await service.list(u.bruno!, g)).filter((r) => r.id === regraQr);
    expect(view!.runCount).toBe(2);
  });

  it('uma falha não derruba as outras: sem vínculo e sem assento viram falha visível', async () => {
    const quest = await service.create(u.bruno!, g, {
      name: 'Anamnese na entrada',
      trigger: 'MEMBER_JOINED',
      action: 'SEND_QUESTIONNAIRE',
      actionParams: { questionnaireId: questionarioHelena },
    });
    const assento = await service.create(u.bruno!, g, {
      trigger: 'JOINED_VIA_INVITE',
      triggerParams: { inviteId: qrId },
      action: 'GRANT_SEAT',
      actionParams: { programId: programaId },
      confirmSeatCost: true,
    });
    await entra('fabio', g, qrId); // libera o Bruno
    await entra('gil', g, qrId, []); // não liberou ninguém
    await service.sweep();

    const runs = await prisma.automationRun.findMany({
      where: { automationId: { in: [quest.id, assento.id, regraQr] } },
      include: { membership: { select: { userId: true } } },
    });
    const de = (rule: string, k: string) =>
      runs.find((r) => r.automationId === rule && r.membership.userId === u[k]);
    expect(de(quest.id, 'fabio')?.status).toBe('DONE');
    expect(de(quest.id, 'gil')).toMatchObject({
      status: 'FAILED',
      error: expect.stringContaining('acompanhamento'),
    });
    // O programa tem 1 assento: um ganha, o outro falha com o motivo.
    const assentos = [de(assento.id, 'fabio'), de(assento.id, 'gil')];
    expect(assentos.filter((r) => r?.status === 'DONE')).toHaveLength(1);
    expect(assentos.find((r) => r?.status === 'FAILED')?.error).toBe(
      'Sem assento livre no programa.',
    );
    expect(de(regraQr, 'fabio')?.status).toBe('DONE');
    expect(de(regraQr, 'gil')?.status).toBe('FAILED');

    const lista = await service.list(u.bruno!, g);
    const q = lista.find((r) => r.id === quest.id)!;
    expect(q).toMatchObject({ runCount: 1, failedCount: 1 });
    expect(q.failures[0]).toMatchObject({ memberName: 'Gil Silva' });
    const d = await prisma.questionnaireDispatch.findFirstOrThrow({
      where: { id: de(quest.id, 'fabio')!.resultRef! },
    });
    expect(d.trigger).toBe('automation');
    await service.remove(u.bruno!, g, quest.id);
    await service.remove(u.bruno!, g, assento.id);
  });

  it('nenhum gatilho usa dado de saúde, e dar assento pede a confirmação do custo', async () => {
    await expect(
      service.create(u.bruno!, g, {
        trigger: 'MEMBER_JOINED',
        triggerParams: { questionnaireId: questionarioHelena },
        action: 'SEND_PLAN',
        actionParams: { templateId },
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.create(u.bruno!, g, {
        trigger: 'MEMBER_JOINED',
        action: 'GRANT_SEAT',
        actionParams: { programId: programaId },
      }),
    ).rejects.toThrow('Confirme');
  });

  it('isolamento: convite, questionário e programa só desta comunidade; questionário alheio só para o dono', async () => {
    await expect(
      service.create(u.bruno!, g, {
        trigger: 'JOINED_VIA_INVITE',
        triggerParams: { inviteId: outroConviteId },
        action: 'SEND_PLAN',
        actionParams: { templateId },
      }),
    ).rejects.toThrow(NotFoundException);
    // O alheio, dono da outra academia, não usa o modelo nem a regra daqui.
    await expect(
      service.create(u.alheio!, outro, {
        trigger: 'MEMBER_JOINED',
        action: 'SEND_PLAN',
        actionParams: { templateId },
      }),
    ).rejects.toThrow(NotFoundException);
    await expect(service.pause(u.alheio!, outro, regraQr)).rejects.toThrow(NotFoundException);
    await expect(service.list(u.alheio!, g)).rejects.toThrow(NotFoundException);
    // O Carlos é profissional, mas o questionário é da Helena.
    await expect(
      service.create(u.carlos!, g, {
        trigger: 'MEMBER_JOINED',
        action: 'SEND_QUESTIONNAIRE',
        actionParams: { questionnaireId: questionarioHelena },
      }),
    ).rejects.toThrow(ForbiddenException);
    // Dar assento cobra: profissional não cria.
    await expect(
      service.create(u.helena!, g, {
        trigger: 'MEMBER_JOINED',
        action: 'GRANT_SEAT',
        actionParams: { programId: programaId },
        confirmSeatCost: true,
      }),
    ).rejects.toThrow(ForbiddenException);
    // Membro não cria nem lista.
    await expect(service.list(u.ana!, g)).rejects.toThrow(ForbiddenException);
    // Quem entra na outra academia nunca recebe pela regra desta.
    await entra('hugo', outro, outroConviteId);
    await service.sweep();
    expect(
      await prisma.automationRun.count({
        where: { membership: { groupId: outro } },
      }),
    ).toBe(0);
  });

  it('a demonstração fica fora das execuções reais', async () => {
    const t = await prisma.groupPlanTemplate.create({
      data: {
        groupId: demo,
        authorId: u.dona!,
        kind: 'WORKOUT',
        title: 'Plano da demo',
        snapshot: (await prisma.groupPlanTemplate.findUniqueOrThrow({ where: { id: templateId } }))
          .snapshot as object,
        snapshotVersion: PLAN_SNAPSHOT_VERSION,
      },
    });
    const r = await service.create(u.dona!, demo, {
      trigger: 'MEMBER_JOINED',
      action: 'SEND_PLAN',
      actionParams: { templateId: t.id },
    });
    await entra('iris', demo, null, ['dona']);
    await service.sweep();
    expect(await service.emit({ trigger: 'MEMBER_JOINED', groupId: demo, membershipId: 'x' })).toBe(
      0,
    );
    expect(await prisma.automationRun.count({ where: { automationId: r.id } })).toBe(0);
  });

  it('execução parada no meio não é repetida: vira falha, e o mesmo evento não roda de novo', async () => {
    const mJonas = await entra('jonas', g, instaId);
    const r = await prisma.automation.create({
      data: {
        groupId: g,
        trigger: 'JOINED_VIA_INVITE',
        triggerParams: { inviteId: instaId },
        action: 'SEND_PLAN',
        actionParams: { templateId },
        createdById: u.bruno!,
        activeSince: new Date(Date.now() - 60_000),
      },
    });
    await prisma.automationRun.create({
      data: {
        automationId: r.id,
        membershipId: mJonas,
        eventKey: 'joined',
        claimedAt: new Date(Date.now() - 11 * 60_000),
      },
    });
    await service.sweep();
    const run = await prisma.automationRun.findFirstOrThrow({
      where: { automationId: r.id, membershipId: mJonas },
    });
    expect(run.status).toBe('FAILED');
    expect(run.error).toContain('parou no meio');
    expect(await ofertasDe('jonas')).toBe(0);
    // A Carla entrou pelo Instagram antes desta regra existir... e dentro da
    // janela do activeSince: roda para ela, uma vez.
    expect(
      await prisma.automationRun.count({ where: { automationId: r.id, status: 'DONE' } }),
    ).toBe(1);
    await prisma.automation.delete({ where: { id: r.id } });
  });

  it('entrou pelo QR da recepção (#390): o check-in roda a regra na hora, uma vez por pessoa', async () => {
    const r = await service.create(u.bruno!, g, {
      name: 'Anamnese no primeiro check-in',
      trigger: 'RECEPTION_CHECKIN',
      action: 'SEND_PLAN',
      actionParams: { templateId },
    });
    const config = { get: () => 'https://fat.ia.br' } as unknown as ConfigService;
    const media = { viewOrNull: async () => null } as unknown as MediaService;
    const checkins = new CheckinService(prisma, media, config, service);
    const semMotor = new CheckinService(prisma, media, config);
    const qr = await checkins.qr(u.bruno!, g);
    // A Eva já recebeu o plano pela regra do link; a Fábio também. A Carla, não
    // pelo QR. O check-in manda o plano já, sem esperar a passada.
    const antes = await ofertasDe('carla');
    await checkins.checkin(u.carla!, g, qr.token);
    await new Promise((ok) => setTimeout(ok, 300));
    const runs = await prisma.automationRun.findMany({ where: { automationId: r.id } });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'DONE', eventKey: 'checkin' });
    expect(await ofertasDe('carla')).toBe(Math.max(antes, 1));
    // Ler de novo, ou a passada achar a visita, não roda outra vez.
    await checkins.checkin(u.carla!, g, qr.token);
    await service.sweep();
    expect(await prisma.automationRun.count({ where: { automationId: r.id } })).toBe(1);
    // Se o evento se perde (aqui, um check-in sem o motor), a passada acha a visita.
    await semMotor.checkin(u.fabio!, g, qr.token);
    expect(await prisma.automationRun.count({ where: { automationId: r.id } })).toBe(1);
    await service.sweep();
    expect(await prisma.automationRun.count({ where: { automationId: r.id } })).toBe(2);
    // O registro à mão na recepção não é "entrou pelo QR".
    const mGil = await prisma.groupMembership.findUniqueOrThrow({
      where: { groupId_userId: { groupId: g, userId: u.gil! } },
    });
    await checkins.manual(u.bruno!, g, mGil.id);
    await service.sweep();
    expect(await prisma.automationRun.count({ where: { automationId: r.id } })).toBe(2);
    expect((await prisma.automation.findUniqueOrThrow({ where: { id: r.id } })).runCount).toBe(2);
    await service.remove(u.bruno!, g, r.id);
  });

  it('compra paga e fim do programa disparam para quem comprou e para quem tinha o assento', async () => {
    const oferta = await prisma.groupOffer.create({
      data: {
        groupId: g,
        slug: `${stamp}-verao`,
        title: 'Verão 21',
        priceCents: 9900,
        status: 'ACTIVE',
        programId: programaId,
      },
    });
    const compra = await service.create(u.bruno!, g, {
      trigger: 'PROGRAM_PURCHASED',
      triggerParams: { offerId: oferta.id },
      action: 'SEND_PLAN',
      actionParams: { templateId },
    });
    expect(compra.triggerTarget).toEqual({ id: oferta.id, name: 'Verão 21' });
    await prisma.groupOfferPurchase.createMany({
      data: [
        {
          offerId: oferta.id,
          userId: u.carla!,
          buyerName: 'Carla',
          buyerEmail: `${stamp}-c@test.local`,
          amountCents: 9900,
          status: 'PAID',
          paidAt: new Date(),
        },
        {
          offerId: oferta.id,
          userId: u.diego!,
          buyerName: 'Diego',
          buyerEmail: `${stamp}-d@test.local`,
          amountCents: 9900,
          status: 'PENDING',
        },
      ],
    });
    await service.sweep();
    expect(await ofertasDe('carla')).toBe(1);
    expect(await ofertasDe('diego')).toBe(0);

    // Um programa que acabou há pouco, com a Diego no assento.
    const fim = await prisma.groupProgram.create({
      data: {
        groupId: g,
        poolId,
        name: 'Turma das 6h',
        kind: 'CLASS',
        seats: 2,
        startsAt: new Date(Date.now() - 30 * 86_400_000),
        endsAt: new Date(Date.now() + 2_000),
        unitPriceCents: 1490,
        amountCents: 1490,
        chargeStatus: 'ACTIVE',
      },
    });
    const mDiego = await prisma.groupMembership.findUniqueOrThrow({
      where: { groupId_userId: { groupId: g, userId: u.diego! } },
    });
    await prisma.groupSeatAssignment.create({
      data: { poolId, programId: fim.id, membershipId: mDiego.id },
    });
    const terminou = await service.create(u.bruno!, g, {
      trigger: 'PROGRAM_ENDED',
      triggerParams: { programId: fim.id },
      action: 'SEND_PLAN',
      actionParams: { templateId },
    });
    await service.sweep(); // ainda não acabou
    expect(await ofertasDe('diego')).toBe(0);
    await service.sweep(new Date(Date.now() + 5_000));
    expect(await ofertasDe('diego')).toBe(1);
    await service.remove(u.bruno!, g, compra.id);
    await service.remove(u.bruno!, g, terminou.id);
  });

  describe('revisão do PR #509', () => {
    // (1) A regra roda em nome de quem a criou (`createdById`). O Carlos trocava
    // o questionário da regra da Helena pelo dele, e ele saía em nome da Helena.
    it('profissional não edita, pausa nem apaga a regra de outro autor', async () => {
      const doCarlos = (await questionnaires.create(u.carlos!, g, { templateKey: 'par-q' })).id;
      const regra = await service.create(u.helena!, g, {
        trigger: 'MEMBER_JOINED',
        action: 'SEND_QUESTIONNAIRE',
        actionParams: { questionnaireId: questionarioHelena },
      });
      const edit = await service
        .update(u.carlos!, g, regra.id, { actionParams: { questionnaireId: doCarlos } })
        .then(
          () => 'aceitou',
          (e: unknown) => e,
        );
      await entra('kiko', g, null, ['helena']);
      await service.sweep();
      expect(
        await prisma.questionnaireDispatch.count({
          where: { questionnaireId: doCarlos, authorId: u.helena! },
        }),
      ).toBe(0);
      expect(edit).toBeInstanceOf(ForbiddenException);
      await expect(service.pause(u.carlos!, g, regra.id)).rejects.toThrow(ForbiddenException);
      await expect(service.remove(u.carlos!, g, regra.id)).rejects.toThrow(ForbiddenException);
      // A autora mexe na dela.
      await expect(service.pause(u.helena!, g, regra.id)).resolves.toMatchObject({
        enabled: false,
      });
      await service.remove(u.helena!, g, regra.id);
    });

    it('profissional não edita a regra do dono para mandar plano a quem não acompanha', async () => {
      const doDono = await service.create(u.bruno!, g, {
        trigger: 'JOINED_VIA_INVITE',
        triggerParams: { inviteId: instaId },
        action: 'SEND_QUESTIONNAIRE',
        actionParams: { questionnaireId: questionarioHelena },
      });
      await expect(
        service.update(u.carlos!, g, doDono.id, {
          action: 'SEND_PLAN',
          actionParams: { templateId },
        }),
      ).rejects.toThrow(ForbiddenException);
      expect((await prisma.automation.findUniqueOrThrow({ where: { id: doDono.id } })).action).toBe(
        'SEND_QUESTIONNAIRE',
      );
      await service.remove(u.bruno!, g, doDono.id);
    });

    it('o dono edita a regra de outro autor, e os alvos valem para quem vai rodar', async () => {
      const doBruno = (await questionnaires.create(u.bruno!, g, { templateKey: 'par-q' })).id;
      const regra = await service.create(u.helena!, g, {
        trigger: 'MEMBER_JOINED',
        action: 'SEND_QUESTIONNAIRE',
        actionParams: { questionnaireId: questionarioHelena },
      });
      // O questionário do Bruno sairia em nome da Helena: recusado.
      await expect(
        service.update(u.bruno!, g, regra.id, { actionParams: { questionnaireId: doBruno } }),
      ).rejects.toThrow(ForbiddenException);
      // Dar assento cobra, e a Helena não tem `billing.manage`: recusado também.
      await expect(
        service.update(u.bruno!, g, regra.id, {
          action: 'GRANT_SEAT',
          actionParams: { programId: programaId },
          confirmSeatCost: true,
        }),
      ).rejects.toThrow(ForbiddenException);
      // Renomear e pausar, sim; a regra segue da Helena.
      const r = await service.update(u.bruno!, g, regra.id, { name: 'Anamnese' });
      expect(r).toMatchObject({ name: 'Anamnese', createdBy: { name: 'Helena Silva' } });
      await service.remove(u.bruno!, g, regra.id);
    });

    it('o envio por automação confere que o autor pode usar o questionário', async () => {
      const doCarlos = (await questionnaires.create(u.carlos!, g, { templateKey: 'par-q' })).id;
      await expect(
        questionnaires.dispatchTo(doCarlos, [{ userId: u.kiko! }], {
          authorId: u.helena!,
          trigger: 'automation',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    // (2) Editar o gatilho mantinha o `activeSince` antigo, e a passada disparava
    // para o que aconteceu antes da edição (até 7 dias para trás).
    it('trocar o gatilho não dispara para o que aconteceu antes da edição', async () => {
      const regra = await service.create(u.bruno!, g, {
        trigger: 'JOINED_VIA_INVITE',
        triggerParams: { inviteId: instaId },
        action: 'SEND_PLAN',
        actionParams: { templateId },
      });
      await entra('lia', g, qrId);
      await service.sweep();
      expect(await prisma.automationRun.count({ where: { automationId: regra.id } })).toBe(0);
      await service.update(u.bruno!, g, regra.id, { triggerParams: { inviteId: qrId } });
      await service.sweep();
      expect(await prisma.automationRun.count({ where: { automationId: regra.id } })).toBe(0);
      await service.remove(u.bruno!, g, regra.id);
    });

    // Reentrada: sair não apaga a associação (vira LEFT), então o histórico fica,
    // e quem volta não recebe de novo o envio de "entrou" (uma vez por pessoa).
    it('quem sai e volta não recebe de novo o envio de entrou', async () => {
      const regra = await service.create(u.bruno!, g, {
        trigger: 'MEMBER_JOINED',
        action: 'SEND_PLAN',
        actionParams: { templateId },
      });
      const mid = await entra('mara', g, null);
      await service.sweep();
      expect(await ofertasDe('mara')).toBe(1);
      await prisma.groupMembership.update({
        where: { id: mid },
        data: { status: 'LEFT', leftAt: new Date() },
      });
      await prisma.groupMembership.update({
        where: { id: mid },
        data: { status: 'ACTIVE', leftAt: null, joinedAt: new Date() },
      });
      await service.sweep();
      expect(await prisma.automationRun.count({ where: { automationId: regra.id } })).toBe(1);
      expect(await ofertasDe('mara')).toBe(1);
      await service.remove(u.bruno!, g, regra.id);
    });
  });
});
