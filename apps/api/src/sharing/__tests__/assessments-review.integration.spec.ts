import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AssessmentService } from '../../assessments/assessment.service';
import { PrismaService } from '../../common/prisma.service';
import type { NotificationService } from '../../notifications/notification.service';
import { addDaysIso, todayInTz } from '../../progress/helpers/date-tz';
import { ProgressService } from '../../progress/progress.service';
import type { StepLogService } from '../../progress/step-log.service';
import type { WaterLogService } from '../../progress/water-log.service';
import { AccessAuditService } from '../access-audit.service';
import { AssessmentTeamService } from '../assessment-team.service';
import { CreateAssessmentRequestDto } from '../dto/assessment-team.dto';
import { ProfessionalAccessService } from '../professional-access.service';
import { MembershipService } from '../membership.service';
import { ProfessionalLinkService } from '../professional-link.service';

/** Revisão adversarial do PR #505 (#383). Cada teste falha pelo defeito apontado. */
describe('revisão PR #505', () => {
  const prisma = new PrismaService();
  const notify = jest.fn();
  const notifications = { notify } as unknown as NotificationService;
  const access = new ProfessionalAccessService(prisma, new AccessAuditService(prisma));
  const assessments = new AssessmentService(prisma, notifications, access);
  const progress = new ProgressService(
    prisma,
    {} as unknown as StepLogService,
    {} as unknown as WaterLogService,
  );
  const team = new AssessmentTeamService(prisma, access, assessments, notifications, progress);
  const TZ = 'America/Sao_Paulo';
  const today = todayInTz(TZ);
  const stamp = `r505-${Date.now()}`;
  const criados: string[] = [];
  let n = 0;
  let groupId = '';
  const ids = { ana: '', helena: '', outraPro: '', dono: '', anaM: '', helenaM: '', outraM: '' };

  async function pessoa(nome: string) {
    n += 1;
    const u = await prisma.user.create({
      data: {
        logtoSub: `${stamp}-${n}`,
        email: `${stamp}-${n}@test.local`,
        name: nome,
        timezone: TZ,
      },
    });
    criados.push(u.id);
    return u.id;
  }

  beforeAll(async () => {
    await prisma.$connect();
    ids.ana = await pessoa('Ana');
    ids.helena = await pessoa('Helena');
    ids.outraPro = await pessoa('Outra Pro');
    ids.dono = await pessoa('Dono');
    groupId = (
      await prisma.group.create({
        data: {
          type: 'SPONSORED',
          name: 'Academia',
          slug: `${stamp}-g`,
          ownerId: ids.dono,
          proSeeOnlyAssigned: true,
        },
      })
    ).id;
    await prisma.groupMembership.createMany({
      data: [
        { groupId, userId: ids.dono, role: 'OWNER', status: 'ACTIVE' },
        { groupId, userId: ids.helena, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId, userId: ids.outraPro, role: 'PROFESSIONAL', status: 'ACTIVE' },
      ],
    });
    const ms = await prisma.groupMembership.findMany({ where: { groupId } });
    ids.helenaM = ms.find((m) => m.userId === ids.helena)!.id;
    ids.outraM = ms.find((m) => m.userId === ids.outraPro)!.id;
    ids.anaM = (
      await prisma.groupMembership.create({
        data: {
          groupId,
          userId: ids.ana,
          role: 'MEMBER',
          status: 'ACTIVE',
          accompaniedById: ids.helenaM,
        },
      })
    ).id;
    await prisma.professionalLink.create({
      data: { subjectUserId: ids.ana, professionalId: ids.helena, groupId, scopes: ['BODY'] },
    });
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: groupId } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  async function pedido() {
    await prisma.assessmentRequest.updateMany({
      where: { userId: ids.ana, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    const [r] = await team.createRequests(ids.helena, groupId, {
      membershipIds: [ids.anaM],
      sections: ['WEIGHT_HEIGHT'],
      dueOn: addDaysIso(today, 7),
      performer: 'MEMBER',
    });
    return r.id;
  }

  it('confirmar duas vezes ao mesmo tempo não duplica o peso', async () => {
    const a = await team.recordForStudent(ids.helena, ids.anaM, { weightKg: 70 });
    await Promise.allSettled([
      assessments.confirm(ids.ana, TZ, a.id),
      assessments.confirm(ids.ana, TZ, a.id),
      assessments.confirm(ids.ana, TZ, a.id),
    ]);
    const logs = await prisma.weightLog.count({
      where: { userId: ids.ana, notes: 'Avaliação física', weightKg: 70 },
    });
    expect(logs).toBe(1);
  });

  it('"Lembrar" respeita o "profissionais veem só quem acompanham"', async () => {
    const id = await pedido();
    // A Outra Pro não acompanha a Ana: não lista o pedido, logo também não pode lembrar.
    const lista = await team.listRequests(ids.outraPro, groupId);
    expect(lista.requests.map((r) => r.id)).not.toContain(id);
    await expect(team.remind(ids.outraPro, groupId, id)).rejects.toThrow();
  });

  it('pedir avaliação com as 6 seções é aceito', async () => {
    const dto = plainToInstance(CreateAssessmentRequestDto, {
      membershipIds: [ids.anaM],
      sections: ['WEIGHT_HEIGHT', 'CIRCUMFERENCES', 'SKINFOLDS', 'BIOIMPEDANCE', 'VITALS', 'TESTS'],
      dueOn: addDaysIso(today, 7),
      performer: 'MEMBER',
    });
    expect(await validate(dto)).toEqual([]);
  });

  it('dois "Pedir avaliação" juntos não abrem dois pedidos para a mesma pessoa', async () => {
    await prisma.assessmentRequest.updateMany({
      where: { userId: ids.ana, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    const dto = {
      membershipIds: [ids.anaM],
      sections: ['WEIGHT_HEIGHT' as const],
      dueOn: addDaysIso(today, 7),
      performer: 'MEMBER' as const,
    };
    await Promise.allSettled([
      team.createRequests(ids.helena, groupId, dto),
      team.createRequests(ids.helena, groupId, dto),
    ]);
    expect(
      await prisma.assessmentRequest.count({ where: { userId: ids.ana, status: 'PENDING' } }),
    ).toBe(1);
  });

  it('confirmar a avaliação de um pedido cancelado não avisa a equipe "feita"', async () => {
    const id = await pedido();
    const a = await team.recordForStudent(ids.helena, ids.anaM, { weightKg: 71, requestId: id });
    await team.cancelRequest(ids.helena, groupId, id);
    notify.mockClear();
    await assessments.confirm(ids.ana, TZ, a.id);
    expect(notify).not.toHaveBeenCalled();
  });

  it('saindo da comunidade, o pedido aberto não segue pendente para a equipe', async () => {
    const id = await pedido();
    await prisma.groupMembership.update({ where: { id: ids.anaM }, data: { status: 'LEFT' } });
    try {
      const lista = await team.listRequests(ids.dono, groupId);
      const r = lista.requests.find((x) => x.id === id);
      expect(r === undefined || r.status === 'CANCELLED').toBe(true);
    } finally {
      await prisma.groupMembership.update({ where: { id: ids.anaM }, data: { status: 'ACTIVE' } });
    }
  });

  it('sair pelo leave() cancela o pedido aberto e para a repetição', async () => {
    const id = await pedido();
    await prisma.assessmentRequest.update({ where: { id }, data: { repeatEveryDays: 30 } });
    const memberships = new MembershipService(
      prisma,
      new ProfessionalLinkService(prisma),
      notifications,
    );
    await memberships.leave(ids.ana, groupId);
    try {
      const r = await prisma.assessmentRequest.findUniqueOrThrow({ where: { id } });
      expect(r).toMatchObject({ status: 'CANCELLED', repeatEveryDays: null });
    } finally {
      await prisma.groupMembership.update({ where: { id: ids.anaM }, data: { status: 'ACTIVE' } });
      await prisma.professionalLink.updateMany({
        where: { subjectUserId: ids.ana, groupId },
        data: { revokedAt: null, revokedReason: null },
      });
    }
  });

  it('valor fora da faixa é 400 (controle)', async () => {
    await expect(assessments.create(ids.ana, TZ, { weightKg: -5 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
