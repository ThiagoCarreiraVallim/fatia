import { HabitFrequency, HabitKind } from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import { HabitService } from '../../habits/habit.service';
import type { NotificationService } from '../../notifications/notification.service';
import { AccessAuditService } from '../access-audit.service';
import { GroupHabitService } from '../group-habit.service';
import { ProfessionalAccessService } from '../professional-access.service';

/** A tabela do envio (Pn-34) segue a regra do envio: só quem acompanha e só quem está ativo (revisão do PR #504). */
describe('hábitos da equipe: quem aparece na tabela do envio (#390)', () => {
  const prisma = new PrismaService();
  const notifications = { notify: jest.fn() } as unknown as NotificationService;
  const access = new ProfessionalAccessService(prisma, new AccessAuditService(prisma));
  const habits = new HabitService(prisma);
  const team = new GroupHabitService(prisma, access, notifications);
  const TZ = 'America/Sao_Paulo';
  const stamp = `r504-${Date.now()}`;
  const u: Record<string, string> = {};
  const m: Record<string, string> = {};
  const criados: string[] = [];
  let g = '';
  let tplId = '';

  beforeAll(async () => {
    let n = 0;
    for (const k of ['dono', 'helena', 'paulo', 'ana', 'bia']) {
      n += 1;
      const user = await prisma.user.create({
        data: { logtoSub: `${stamp}-${n}`, email: `${stamp}-${n}@t.local`, name: k, timezone: TZ },
      });
      criados.push(user.id);
      u[k] = user.id;
    }
    g = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'R504', slug: `${stamp}-g`, ownerId: u.dono! },
      })
    ).id;
    await prisma.groupMembership.createMany({
      data: [
        { groupId: g, userId: u.dono!, role: 'OWNER', status: 'ACTIVE' },
        { groupId: g, userId: u.helena!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId: g, userId: u.paulo!, role: 'PROFESSIONAL', status: 'ACTIVE' },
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
    // Ana e Bia só têm vínculo com a Helena. O Paulo não acompanha ninguém.
    await prisma.professionalLink.createMany({
      data: [
        { subjectUserId: u.ana!, professionalId: u.helena!, groupId: g, scopes: ['HABITS'] },
        { subjectUserId: u.bia!, professionalId: u.helena!, groupId: g, scopes: ['HABITS'] },
      ],
    });
    tplId = (
      await team.create(u.helena!, g, {
        name: 'Tomar remédio',
        kind: HabitKind.BOOLEAN,
        frequency: HabitFrequency.DAILY,
      })
    ).id;
    await team.send(u.helena!, g, tplId, [m.ana!, m.bia!]);
    const pend = await prisma.habit.findFirstOrThrow({
      where: { userId: u.ana!, fromTemplateId: tplId },
    });
    await habits.accept({ userId: u.ana!, timezone: TZ }, pend.id);
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: g } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  it('status(): profissional sem vínculo não vê nome nem resposta de quem não acompanha', async () => {
    const st = await team.status(u.paulo!, g, tplId);
    expect(st.rows.map((r) => r.name)).toEqual([]);
    // Nem o "enviado para N" da biblioteca conta quem ele não acompanha.
    const lista = await team.list(u.paulo!, g);
    expect(lista.community.find((t) => t.id === tplId)?.sentCount).toBe(0);
    expect((await team.list(u.helena!, g)).community.find((t) => t.id === tplId)?.sentCount).toBe(
      2,
    );
  });

  it('status(): quem saiu da comunidade some da tabela da equipe (ADR 052 item 5)', async () => {
    await prisma.groupMembership.update({ where: { id: m.bia! }, data: { status: 'LEFT' } });
    const st = await team.status(u.helena!, g, tplId);
    expect(st.rows.map((r) => r.name)).not.toContain('bia');
  });
});
