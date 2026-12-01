import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import type { NotificationService } from '../../notifications/notification.service';
import { AccessAuditService } from '../access-audit.service';
import { QuestionnaireAnswerService } from '../questionnaire-answer.service';
import { QuestionnaireService } from '../questionnaire.service';

/** Revisão adversarial do PR #503: cada teste falha por um defeito. */
describe('review PR #503', () => {
  const prisma = new PrismaService();
  const notify = jest.fn();
  const notifyGrouped = jest.fn();
  const notifications = { notify, notifyGrouped } as unknown as NotificationService;
  const service = new QuestionnaireService(prisma, new AccessAuditService(prisma), notifications);
  const answers = new QuestionnaireAnswerService(prisma, notifications);
  const stamp = `r503-${Date.now()}`;
  const u: Record<string, string> = {};
  const m: Record<string, string> = {};
  let g = '';

  beforeAll(async () => {
    await prisma.$connect();
    for (const k of ['dono', 'helena', 'carlos', 'ana']) {
      u[k] = (
        await prisma.user.create({
          data: { logtoSub: `${stamp}-${k}`, email: `${stamp}-${k}@test.local`, name: k },
        })
      ).id;
    }
    g = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'G', slug: `${stamp}-g`, ownerId: u.dono! },
      })
    ).id;
    const roles = { dono: 'OWNER', helena: 'PROFESSIONAL', carlos: 'PROFESSIONAL', ana: 'MEMBER' };
    for (const [k, role] of Object.entries(roles)) {
      m[k] = (
        await prisma.groupMembership.create({
          data: { groupId: g, userId: u[k]!, role: role as 'MEMBER', status: 'ACTIVE' },
        })
      ).id;
    }
    // A Ana compartilha com a Helena, com o Carlos e com o dono.
    await prisma.professionalLink.createMany({
      data: ['helena', 'carlos', 'dono'].map((k) => ({
        subjectUserId: u.ana!,
        professionalId: u[k]!,
        groupId: g,
        scopes: ['WORKOUT' as const],
      })),
    });
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: g } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(u) } } });
    await prisma.$disconnect();
  });

  async function answeredByAna(visibleToAuthorOnly: boolean) {
    const q = await service.create(u.helena!, g, {
      title: `Dor ${Math.random()}`,
      visibleToAuthorOnly,
      questions: [{ type: 'YES_NO', text: 'Dor?', required: true }],
    });
    notifyGrouped.mockClear();
    const { dispatchId } = await service.send(u.helena!, g, q.id, { membershipIds: [m.ana!] });
    const r = await prisma.questionnaireResponse.findFirstOrThrow({ where: { dispatchId } });
    const form = await answers.get(u.ana!, r.id);
    await answers.submit(u.ana!, r.id, { [form.questions[0]!.id]: true });
    return { questionnaireId: q.id, responseId: r.id };
  }

  it('o dono não lê, depois de abrir o questionário, o que a Ana respondeu só para a Helena', async () => {
    const { questionnaireId, responseId } = await answeredByAna(true);
    // O dono não muda quem vê o questionário da Helena; e, mesmo que mude, vale o envio.
    await expect(
      service.update(u.dono!, g, questionnaireId, { visibleToAuthorOnly: false }),
    ).rejects.toThrow(ForbiddenException);
    await prisma.questionnaire.update({
      where: { id: questionnaireId },
      data: { visibleToAuthorOnly: false },
    });
    await expect(service.readResponse(u.dono!, g, questionnaireId, responseId)).rejects.toThrow();
  });

  it('a própria autora não expõe ao Carlos, depois, a resposta dada como "só ela vê"', async () => {
    const { questionnaireId, responseId } = await answeredByAna(true);
    await service.update(u.helena!, g, questionnaireId, { visibleToAuthorOnly: false });
    await expect(service.readResponse(u.carlos!, g, questionnaireId, responseId)).rejects.toThrow();
  });

  it('o aviso do envio não diz "Só Helena vê" quando o questionário é aberto à equipe', async () => {
    await answeredByAna(false);
    const envio = notifyGrouped.mock.calls.find((c) => c[0] === u.ana);
    expect(envio![2].body).not.toMatch(/Só .* vê as respostas/);
  });

  describe('suspeitas', () => {
    let tplId = '';
    let sessionId = '';
    beforeAll(async () => {
      tplId = (
        await prisma.groupPlanTemplate.create({
          data: {
            groupId: g,
            authorId: u.helena!,
            kind: 'WORKOUT',
            title: 'Inferior',
            snapshot: { version: 1 },
            snapshotVersion: 1,
          },
        })
      ).id;
      const plano = await prisma.workoutPlan.create({
        data: { userId: u.ana!, name: 'Inferior', fromTemplateId: tplId },
      });
      const fim = new Date();
      sessionId = (
        await prisma.workoutSession.create({
          data: {
            userId: u.ana!,
            planId: plano.id,
            fromPlan: true,
            startedAt: new Date(fim.getTime() - 3_600_000),
            completedAt: fim,
          },
        })
      ).id;
    });

    it('pós-treino em duas chamadas ao mesmo tempo (replay offline) não dá 500', async () => {
      const a = await service.create(u.helena!, g, {
        title: 'Pós A',
        linkedPlanId: tplId,
        questions: [{ type: 'YES_NO', text: 'Dor?' }],
      });
      const body = { questionnaireId: a.id, skipped: true };
      const r = await Promise.allSettled([
        answers.answerPostWorkout(u.ana!, sessionId, body),
        answers.answerPostWorkout(u.ana!, sessionId, body),
      ]);
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
      expect(await prisma.questionnaireResponse.count({ where: { sessionId } })).toBe(1);
    });

    it('com outro questionário ligado ao plano, a resposta do B não fica na linha do A', async () => {
      const b = await service.create(u.helena!, g, {
        title: 'Pós B',
        linkedPlanId: tplId,
        questions: [{ type: 'YES_NO', text: 'Cansou?' }],
      });
      const vale = await answers.postWorkoutFor(u.ana!, { id: sessionId, planId: null });
      expect(vale).toBeNull();
      const resp = await answers.answerPostWorkout(u.ana!, sessionId, {
        questionnaireId: b.id,
        skipped: true,
      });
      expect(resp.questionnaireId).toBe(b.id);
      const linha = await prisma.questionnaireResponse.findUniqueOrThrow({
        where: { sessionId },
        include: { dispatch: { select: { questionnaireId: true } } },
      });
      expect(linha.questionnaireId).toBe(b.id);
      expect(linha.dispatch.questionnaireId).toBe(b.id);
    });

    it('erro inesperado no envio da recorrência não apaga o próximo envio', async () => {
      const q = await service.create(u.helena!, g, {
        title: 'Semanal',
        recurrence: 'WEEKLY',
        questions: [{ type: 'YES_NO', text: 'Treinou?' }],
      });
      const { dispatchId, nextAt } = await service.send(u.helena!, g, q.id, {
        membershipIds: [m.ana!],
      });
      const spy = jest.spyOn(service, 'dispatchTo').mockRejectedValueOnce(new Error('banco caiu'));
      await expect(service.runRecurrence(new Date(nextAt!.getTime() + 1000))).rejects.toThrow();
      spy.mockRestore();
      const d = await prisma.questionnaireDispatch.findUniqueOrThrow({ where: { id: dispatchId } });
      expect(d.nextAt?.toISOString()).toBe(nextAt!.toISOString());
    });

    it('a recorrência usa o nextAt agendado, não a hora do job', async () => {
      const q = await service.create(u.helena!, g, {
        title: 'Mensal',
        recurrence: 'MONTHLY',
        questions: [{ type: 'YES_NO', text: 'Treinou?' }],
      });
      const { dispatchId, nextAt } = await service.send(u.helena!, g, q.id, {
        membershipIds: [m.ana!],
      });
      // O job roda 5 h depois do horário marcado.
      await service.runRecurrence(new Date(nextAt!.getTime() + 5 * 3_600_000));
      const novo = await prisma.questionnaireDispatch.findFirstOrThrow({
        where: { questionnaireId: q.id, id: { not: dispatchId } },
      });
      expect(novo.sentAt.toISOString()).toBe(nextAt!.toISOString());
    });
  });
});
