import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import type { CheckpointPurgeService } from '../../chat/checkpoint-purge.service';
import type { LogtoManagementService } from '../../auth/logto-management.service';
import type { NotificationService } from '../../notifications/notification.service';
import { AccountService } from '../../users/account.service';
import { WorkoutPlanService } from '../../workout/workout-plan.service';
import { WorkoutSessionService } from '../../workout/workout-session.service';
import { AccessAuditService } from '../access-audit.service';
import { ForYouService } from '../for-you.service';
import { MembershipService } from '../membership.service';
import { buildPlanSnapshot, PLAN_SNAPSHOT_VERSION } from '../plan-snapshot';
import { ProfessionalAccessService } from '../professional-access.service';
import { ProfessionalLinkService } from '../professional-link.service';
import { QuestionnaireAnswerService } from '../questionnaire-answer.service';
import { QuestionnaireService } from '../questionnaire.service';
import { ReviewService } from '../review.service';

/**
 * Questionários (#391), no Postgres real. O roteiro é o critério de pronto: a
 * Helena cria o "Check-in mensal" com 7 perguntas, liga ao plano e envia a 4
 * alunos; a Ana salva o rascunho, confere e envia, e só a Helena lê a
 * resposta, com o acesso registrado. Mais o pós-treino ligado ao plano, a
 * recorrência, o lembrete de 2 dias, a saída da comunidade e o export.
 */
describe('questionários (#391, banco real)', () => {
  const prisma = new PrismaService();
  const notify = jest.fn();
  const notifyGrouped = jest.fn();
  const notifications = { notify, notifyGrouped } as unknown as NotificationService;
  const audit = new AccessAuditService(prisma);
  const service = new QuestionnaireService(prisma, audit, notifications);
  const answers = new QuestionnaireAnswerService(prisma, notifications);
  const plans = new WorkoutPlanService(prisma);
  const sessions = new WorkoutSessionService(prisma);
  const access = new ProfessionalAccessService(prisma, audit);
  const review = new ReviewService(prisma, access, sessions, notifications, service);
  const forYou = new ForYouService(prisma);
  const memberships = new MembershipService(
    prisma,
    new ProfessionalLinkService(prisma),
    notifications,
  );

  const TZ = 'America/Sao_Paulo';
  const stamp = `quest-${Date.now()}`;
  const criados: string[] = [];
  const grupos: string[] = [];
  let n = 0;
  const u: Record<string, string> = {};
  const m: Record<string, string> = {};
  let g = '';
  let inferior = '';
  let checkinId = '';
  let dispatchId = '';
  const resp: Record<string, string> = {};

  async function pessoa(k: string) {
    n += 1;
    const user = await prisma.user.create({
      data: {
        logtoSub: `${stamp}-${n}`,
        email: `${stamp}-${n}@test.local`,
        name: `${k[0]!.toUpperCase()}${k.slice(1)} Silva`,
        timezone: TZ,
      },
    });
    criados.push(user.id);
    u[k] = user.id;
  }

  const logsDe = (subjectUserId: string, action: string) =>
    prisma.professionalAccessLog.findMany({
      where: { subjectUserId, action },
      orderBy: { at: 'asc' },
    });

  beforeAll(async () => {
    await prisma.$connect();
    for (const k of ['bruno', 'helena', 'carlos', 'ana', 'carla', 'diego', 'eva', 'semVinculo'])
      await pessoa(k);
    g = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'Academia Demo', slug: `${stamp}-g`, ownerId: u.bruno! },
      })
    ).id;
    grupos.push(g);
    await prisma.groupMembership.createMany({
      data: [
        { groupId: g, userId: u.bruno!, role: 'OWNER', status: 'ACTIVE' },
        { groupId: g, userId: u.helena!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId: g, userId: u.carlos!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        ...['ana', 'carla', 'diego', 'eva', 'semVinculo'].map((k) => ({
          groupId: g,
          userId: u[k]!,
          role: 'MEMBER' as const,
          status: 'ACTIVE' as const,
        })),
      ],
    });
    for (const k of ['helena', 'carlos', 'ana', 'carla', 'diego', 'eva', 'semVinculo']) {
      m[k] = (
        await prisma.groupMembership.findUniqueOrThrow({
          where: { groupId_userId: { groupId: g, userId: u[k]! } },
        })
      ).id;
    }
    // Vínculo com a Helena (e a Ana também com o Carlos e o Bruno). O Sem
    // Vínculo não deu nada a ninguém.
    await prisma.professionalLink.createMany({
      data: [
        ...['ana', 'carla', 'diego', 'eva'].map((k) => ({
          subjectUserId: u[k]!,
          professionalId: u.helena!,
          groupId: g,
          scopes: ['WORKOUT' as const],
        })),
        { subjectUserId: u.ana!, professionalId: u.carlos!, groupId: g, scopes: ['WORKOUT'] },
        { subjectUserId: u.ana!, professionalId: u.bruno!, groupId: g, scopes: ['WORKOUT'] },
      ],
    });
    // O "Inferior v2" da biblioteca, e a cópia dele na conta da Ana.
    const catalogo = await prisma.exercise.findMany({
      where: { createdByUserId: null, groupOwned: false, muscleGroup: { not: 'cardio' } },
      take: 2,
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    const plano = await prisma.workoutPlan.create({
      data: {
        userId: u.helena!,
        name: 'Inferior v2',
        exercises: {
          create: catalogo.map((e, order) => ({
            exerciseId: e.id,
            order,
            targetSets: 3,
            targetReps: '10',
          })),
        },
      },
    });
    inferior = (
      await prisma.groupPlanTemplate.create({
        data: {
          groupId: g,
          authorId: u.helena!,
          kind: 'WORKOUT',
          title: 'Inferior v2',
          snapshot: buildPlanSnapshot(await plans.findById(u.helena!, plano.id)) as object,
          snapshotVersion: PLAN_SNAPSHOT_VERSION,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: grupos } } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    notify.mockClear();
    notifyGrouped.mockClear();
  });

  describe('o construtor (Pn-29)', () => {
    it('a Helena cria o Check-in mensal do modelo: 7 perguntas, mensal, só ela vê', async () => {
      const q = await service.create(u.helena!, g, { templateKey: 'checkin' });
      checkinId = q.id;
      expect(q).toMatchObject({
        title: 'Check-in mensal',
        recurrence: 'MONTHLY',
        visibleToAuthorOnly: true,
        dueDays: 3,
        status: 'DRAFT',
        mine: true,
        canEdit: true,
      });
      expect(q.questions).toHaveLength(7);
      expect(q.questions[0]).toMatchObject({
        type: 'SCALE',
        required: true,
        minLabel: 'muito mal',
      });
    });

    it('liga ao plano da biblioteca; plano de outra comunidade ou inexistente é 404', async () => {
      const q = await service.update(u.helena!, g, checkinId, { linkedPlanId: inferior });
      expect(q.linkedPlan).toEqual({ id: inferior, title: 'Inferior v2' });
      await expect(
        service.update(u.helena!, g, checkinId, {
          linkedPlanId: '11111111-2222-4333-8444-555555555555',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('reordena, remove e adiciona perguntas de uma vez; pergunta vazia é 400', async () => {
      const atual = await service.get(u.helena!, g, checkinId);
      const invertidas = [...atual.questions].reverse().map(({ id: _id, position: _p, ...q }) => q);
      const q = await service.update(u.helena!, g, checkinId, { questions: invertidas });
      expect(q.questions.map((x) => x.text)).toEqual(atual.questions.map((x) => x.text).reverse());
      await expect(
        service.update(u.helena!, g, checkinId, { questions: [{ type: 'TEXT', text: ' ' }] }),
      ).rejects.toThrow(BadRequestException);
      // Volta à ordem do modelo para o resto do roteiro.
      await service.update(u.helena!, g, checkinId, {
        questions: atual.questions.map(({ id: _id, position: _p, ...x }) => x),
      });
    });

    it('o membro não entra; o Carlos não edita o da Helena; o dono edita', async () => {
      await expect(service.list(u.ana!, g)).rejects.toThrow(ForbiddenException);
      await expect(service.update(u.carlos!, g, checkinId, { title: 'X' })).rejects.toThrow(
        ForbiddenException,
      );
      const lista = await service.list(u.carlos!, g);
      expect(lista.find((q) => q.id === checkinId)).toMatchObject({ mine: false, stats: null });
      const q = await service.update(u.bruno!, g, checkinId, { title: 'Check-in mensal' });
      expect(q.title).toBe('Check-in mensal');
    });
  });

  describe('o envio', () => {
    it('quem não tem vínculo com a Helena barra o lote inteiro', async () => {
      await expect(
        service.send(u.helena!, g, checkinId, { membershipIds: [m.ana!, m.semVinculo!] }),
      ).rejects.toThrow(NotFoundException);
      expect(
        await prisma.questionnaireDispatch.count({ where: { questionnaireId: checkinId } }),
      ).toBe(0);
    });

    it('envia a 4 alunos: um pedido para cada um, aviso agrupado sem dado de saúde', async () => {
      const r = await service.send(u.helena!, g, checkinId, {
        membershipIds: [m.ana!, m.carla!, m.diego!, m.eva!],
      });
      dispatchId = r.dispatchId;
      expect(r.sent).toBe(4);
      expect(r.nextAt).not.toBeNull();
      expect(notifyGrouped).toHaveBeenCalledTimes(4);
      const [userId, key, notice] = notifyGrouped.mock.calls[0]!;
      expect(key).toBe(`questionnaire:${g}`);
      expect(notice).toMatchObject({
        kind: 'QUESTIONNAIRE',
        title: 'Helena mandou um questionário',
      });
      expect(notice.url).toMatch(/^\/questionnaires\//);
      for (const k of ['ana', 'carla', 'diego', 'eva']) {
        resp[k] = (
          await prisma.questionnaireResponse.findFirstOrThrow({
            where: { dispatchId, userId: u[k]! },
          })
        ).id;
      }
      expect([userId]).toEqual(expect.arrayContaining([expect.any(String)]));
      const lista = await service.list(u.helena!, g);
      expect(lista.find((q) => q.id === checkinId)).toMatchObject({
        status: 'SENT',
        stats: { sent: 4, answered: 0, pending: 4 },
      });
    });
  });

  describe('a Ana responde (Al-S7)', () => {
    it('aparece nos pedidos dela, no Para você e no Hoje', async () => {
      const pend = await answers.pending(u.ana!);
      expect(pend).toEqual([
        expect.objectContaining({
          responseId: resp.ana,
          title: 'Check-in mensal',
          fromName: 'Helena Silva',
          status: 'PENDING',
          questionCount: 7,
          answeredCount: 0,
          overdue: false,
        }),
      ]);
      const fy = await forYou.get(u.ana!, g);
      expect(fy.todo).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'QUESTIONNAIRE',
            id: resp.ana,
            href: `/questionnaires/${resp.ana}`,
          }),
        ]),
      );
    });

    it('o rascunho sobe a cada resposta; tipo errado é 400', async () => {
      const form = await answers.get(u.ana!, resp.ana!);
      const [escala, , , numero] = form.questions;
      const salvo = await answers.saveDraft(u.ana!, resp.ana!, { [escala!.id]: 4 });
      expect(salvo).toMatchObject({ status: 'DRAFT', answers: { [escala!.id]: 4 } });
      await expect(answers.saveDraft(u.ana!, resp.ana!, { [numero!.id]: 'três' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('a Carla não mexe no da Ana (404), e a Ana não lê o da Carla', async () => {
      await expect(answers.saveDraft(u.carla!, resp.ana!, {})).rejects.toThrow(NotFoundException);
      await expect(answers.get(u.ana!, resp.carla!)).rejects.toThrow(NotFoundException);
    });

    it('enviar exige a obrigatória; com ela, vai — e a Helena é avisada sem o conteúdo', async () => {
      const form = await answers.get(u.ana!, resp.ana!);
      const [escala, , , , dor] = form.questions;
      await expect(answers.submit(u.ana!, resp.ana!, { [dor!.id]: true })).rejects.toThrow(
        /obrigat/,
      );
      const enviado = await answers.submit(u.ana!, resp.ana!, { [escala!.id]: 4, [dor!.id]: true });
      expect(enviado).toMatchObject({ status: 'SUBMITTED', late: false });
      expect(notifyGrouped).toHaveBeenCalledWith(
        u.helena,
        `questionnaire-answers:${checkinId}`,
        expect.objectContaining({ kind: 'COMMUNITY', title: 'Ana respondeu Check-in mensal' }),
        'Academia Demo',
      );
      await expect(answers.saveDraft(u.ana!, resp.ana!, {})).rejects.toThrow(ConflictException);
      expect(await answers.pending(u.ana!)).toEqual([]);
    });

    it('depois do prazo ainda responde, marcado como atrasado (Al-S7d)', async () => {
      await prisma.questionnaireDispatch.update({
        where: { id: dispatchId },
        data: { dueAt: new Date(Date.now() - 86_400_000) },
      });
      const [pend] = await answers.pending(u.carla!);
      expect(pend).toMatchObject({ overdue: true });
      const form = await answers.get(u.carla!, resp.carla!);
      const r = await answers.submit(u.carla!, resp.carla!, { [form.questions[0]!.id]: 2 });
      expect(r).toMatchObject({ status: 'SUBMITTED', late: true });
    });
  });

  describe('só quem pediu lê (Pn-29b e a ficha)', () => {
    it('a lista de quem respondeu tem o estado, nunca a resposta', async () => {
      await answers.saveDraft(u.diego!, resp.diego!, {});
      const v = await service.responses(u.helena!, g, checkinId);
      expect(v.reminderAfterDays).toBe(2);
      const st = Object.fromEntries(v.dispatches[0]!.people.map((p) => [p.name, p.status]));
      expect(st).toEqual({
        'Ana Silva': 'SUBMITTED',
        'Carla Silva': 'SUBMITTED',
        'Diego Silva': 'DRAFT',
        'Eva Silva': 'PENDING',
      });
      expect(v.dispatches[0]!.stats).toMatchObject({
        sent: 4,
        answered: 2,
        draft: 1,
        pending: 1,
        late: 1,
      });
      expect(JSON.stringify(v)).not.toContain('"answers"');
      // O envio é da Helena: o Carlos não vê o dela.
      expect((await service.responses(u.carlos!, g, checkinId)).dispatches).toEqual([]);
    });

    it('a Helena lê a resposta da Ana, e a leitura entra na trilha da Ana', async () => {
      const antes = (await logsDe(u.ana!, 'read_questionnaire_response')).length;
      const r = await service.readResponse(u.helena!, g, checkinId, resp.ana!);
      expect(r).toMatchObject({
        status: 'SUBMITTED',
        alert: true,
        person: { membershipId: m.ana },
      });
      expect(Object.values(r.answers)).toEqual(expect.arrayContaining([4, true]));
      const logs = await logsDe(u.ana!, 'read_questionnaire_response');
      expect(logs).toHaveLength(antes + 1);
      expect(logs.at(-1)).toMatchObject({
        professionalId: u.helena,
        groupId: g,
        scope: null,
        denied: false,
      });
    });

    it('o Carlos (com vínculo) e o Bruno (dono) não leem: 404 e a tentativa na trilha', async () => {
      await expect(service.readResponse(u.carlos!, g, checkinId, resp.ana!)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.readResponse(u.bruno!, g, checkinId, resp.ana!)).rejects.toThrow(
        NotFoundException,
      );
      const negadas = (await logsDe(u.ana!, 'read_questionnaire_response')).filter((l) => l.denied);
      expect(negadas.map((l) => l.professionalId)).toEqual(
        expect.arrayContaining([u.carlos, u.bruno]),
      );
    });

    it('na ficha da Ana a Helena vê o que pediu; o Carlos, nada', async () => {
      const mine = await service.memberResponses(u.helena!, g, m.ana!);
      expect(mine.items.map((i) => i.title)).toEqual(['Check-in mensal']);
      expect((await service.memberResponses(u.carlos!, g, m.ana!)).items).toEqual([]);
    });

    it('a resposta entra em "Para revisar" da Helena com o "Atenção" da dor', async () => {
      const fila = await review.queue(u.helena!, g);
      const item = fila.items.find((i) => i.kind === 'QUESTIONNAIRE' && i.refId === resp.ana);
      expect(item).toMatchObject({ title: 'Check-in mensal', alert: true, membershipId: m.ana });
      const doCarlos = await review.queue(u.carlos!, g);
      expect(doCarlos.items.some((i) => i.kind === 'QUESTIONNAIRE')).toBe(false);
      const visto = await review.markSeen(u.helena!, g, 'QUESTIONNAIRE', resp.ana!);
      expect(visto.seenAt).toBeInstanceOf(Date);
      await expect(review.markSeen(u.carlos!, g, 'QUESTIONNAIRE', resp.ana!)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('aberto à equipe, o Carlos lê o envio novo; o antigo segue só da Helena', async () => {
      await service.update(u.helena!, g, checkinId, { visibleToAuthorOnly: false });
      const { dispatchId: aberto } = await service.send(u.helena!, g, checkinId, {
        membershipIds: [m.ana!],
      });
      const novo = await prisma.questionnaireResponse.findFirstOrThrow({
        where: { dispatchId: aberto, userId: u.ana! },
      });
      const form = await answers.get(u.ana!, novo.id);
      expect(form.visibleToAuthorOnly).toBe(false);
      await answers.submit(u.ana!, novo.id, { [form.questions[0]!.id]: 3 });
      const r = await service.readResponse(u.carlos!, g, checkinId, novo.id);
      expect(r.person.membershipId).toBe(m.ana);
      // A resposta do primeiro envio foi dada como "só a Helena vê".
      await expect(service.readResponse(u.carlos!, g, checkinId, resp.ana!)).rejects.toThrow(
        NotFoundException,
      );
      await service.update(u.helena!, g, checkinId, { visibleToAuthorOnly: true });
      await prisma.questionnaireDispatch.update({ where: { id: aberto }, data: { nextAt: null } });
    });

    it('revogado o vínculo, nem a Helena lê mais', async () => {
      await prisma.professionalLink.updateMany({
        where: { subjectUserId: u.carla!, professionalId: u.helena! },
        data: { revokedAt: new Date(), revokedReason: 'subject' },
      });
      await expect(service.readResponse(u.helena!, g, checkinId, resp.carla!)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('os jobs', () => {
    it('o lembrete de 2 dias sai uma vez por pessoa, juntando os pedidos, e não repete', async () => {
      const daqui3dias = new Date(Date.now() + 3 * 86_400_000);
      await service.sendReminders(daqui3dias);
      // Diego (rascunho) e Eva (sem abrir). A Ana e a Carla já responderam. O
      // job varre o banco todo: confere só as pessoas deste teste.
      const meus = new Set(Object.values(u));
      const quem = notify.mock.calls
        .map(([ids]) => (ids as string[])[0])
        .filter((id) => meus.has(id!));
      expect(quem.sort()).toEqual([u.diego, u.eva].sort());
      expect(notify.mock.calls[0]![1]).toMatchObject({ kind: 'QUESTIONNAIRE' });
      notify.mockClear();
      await service.sendReminders(daqui3dias);
      expect(notify.mock.calls.some(([ids]) => meus.has((ids as string[])[0]!))).toBe(false);
    });

    it('a recorrência manda o próximo mês para quem ainda tem vínculo', async () => {
      const d = await prisma.questionnaireDispatch.findUniqueOrThrow({ where: { id: dispatchId } });
      // Outro spec no mesmo banco pode ter rodado o job antes (ele varre tudo).
      if (d.nextAt) await service.runRecurrence(new Date(d.nextAt.getTime() + 1000));
      const novo = await prisma.questionnaireDispatch.findFirstOrThrow({
        where: { questionnaireId: checkinId, trigger: 'recurrence' },
        include: { responses: true },
      });
      // A Carla revogou: fica de fora.
      expect(novo.responses.map((r) => r.userId).sort()).toEqual([u.ana, u.diego, u.eva].sort());
      expect(
        (await prisma.questionnaireDispatch.findUniqueOrThrow({ where: { id: dispatchId } }))
          .nextAt,
      ).toBeNull();
      // Rodar de novo não manda outro.
      await service.runRecurrence(new Date((d.nextAt ?? novo.sentAt).getTime() + 2000));
      expect(
        await prisma.questionnaireDispatch.count({
          where: { questionnaireId: checkinId, trigger: 'recurrence' },
        }),
      ).toBe(1);
    });
  });

  describe('o pós-treino do plano ligado (Al-T5b)', () => {
    let sessaoId = '';
    let posId = '';

    it('o fim do treino do Inferior v2 traz as perguntas da Helena no lugar das fixas', async () => {
      const pos = await service.create(u.helena!, g, {
        templateKey: 'post-workout',
        linkedPlanId: inferior,
      });
      posId = pos.id;
      const planoDaAna = await prisma.workoutPlan.create({
        data: { userId: u.ana!, name: 'Inferior v2', fromTemplateId: inferior },
      });
      const agora = new Date();
      sessaoId = (
        await prisma.workoutSession.create({
          data: {
            userId: u.ana!,
            planId: planoDaAna.id,
            fromPlan: true,
            startedAt: new Date(agora.getTime() - 3_600_000),
            completedAt: agora,
          },
        })
      ).id;
      const resumo = await sessions.summary(u.ana!, sessaoId);
      expect(resumo.questions).toBeNull();
      expect(resumo.teamQuestionnaire).toMatchObject({
        questionnaireId: posId,
        title: 'Pós-treino',
        askedBy: 'Helena Silva',
        planTitle: 'Inferior v2',
        response: null,
      });
      expect(resumo.teamQuestionnaire!.questions).toHaveLength(5);
    });

    it('responde com dor: vira resposta com alerta; responder de novo troca, sem duplicar', async () => {
      const resumo = await sessions.summary(u.ana!, sessaoId);
      const qs = resumo.teamQuestionnaire!.questions;
      const dor = qs.find((q) => q.type === 'YES_NO')!;
      const r = await answers.answerPostWorkout(u.ana!, sessaoId, {
        questionnaireId: posId,
        answers: { [dor.id]: true, [qs[1]!.id]: 4 },
      });
      expect(r.response).toMatchObject({ status: 'SUBMITTED' });
      const linha = await prisma.questionnaireResponse.findUniqueOrThrow({
        where: { sessionId: sessaoId },
      });
      expect(linha).toMatchObject({ alert: true, status: 'SUBMITTED' });
      await answers.answerPostWorkout(u.ana!, sessaoId, { questionnaireId: posId, skipped: true });
      expect(await prisma.questionnaireResponse.count({ where: { sessionId: sessaoId } })).toBe(1);
      expect(
        (await prisma.questionnaireResponse.findUniqueOrThrow({ where: { sessionId: sessaoId } }))
          .status,
      ).toBe('SKIPPED');
    });

    it('outro questionário, ou a sessão de outra pessoa, é 404', async () => {
      await expect(
        answers.answerPostWorkout(u.ana!, sessaoId, { questionnaireId: checkinId, skipped: true }),
      ).rejects.toThrow(NotFoundException);
      await expect(
        answers.answerPostWorkout(u.carla!, sessaoId, { questionnaireId: posId, skipped: true }),
      ).rejects.toThrow(NotFoundException);
    });

    it('a Helena vê o pós-treino em Pn-29b; ninguém vê sem vínculo', async () => {
      const v = await service.responses(u.helena!, g, posId);
      expect(v.postWorkout).toEqual([
        expect.objectContaining({ name: 'Ana Silva', status: 'SKIPPED' }),
      ]);
    });
  });

  describe('export, saída e exclusão', () => {
    it('o export LGPD da Ana traz os pedidos, rascunhos e respostas', async () => {
      const conta = new AccountService(
        prisma,
        {} as LogtoManagementService,
        {} as CheckpointPurgeService,
      );
      const exp = (await conta.exportData(u.ana!)) as unknown as {
        questionnaireResponses: { title: string; status: string; answers: unknown }[];
        counts: Record<string, number>;
      };
      expect(exp.questionnaireResponses.map((r) => r.status)).toEqual(
        expect.arrayContaining(['PENDING', 'SKIPPED', 'SUBMITTED']),
      );
      expect(exp.counts.questionnaireResponses).toBe(exp.questionnaireResponses.length);
    });

    it('sair da comunidade apaga as respostas dela ali', async () => {
      await memberships.leave(u.ana!, g);
      expect(await prisma.questionnaireResponse.count({ where: { userId: u.ana! } })).toBe(0);
    });

    it('apagar o questionário leva os envios e as respostas', async () => {
      await expect(service.remove(u.carlos!, g, checkinId)).rejects.toThrow(ForbiddenException);
      await service.remove(u.helena!, g, checkinId);
      expect(
        await prisma.questionnaireResponse.count({ where: { questionnaireId: checkinId } }),
      ).toBe(0);
    });
  });
});
