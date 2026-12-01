import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma.service';
import type { Notice, NotificationService } from '../../../notifications/notification.service';
import type { MediaService } from '../../../storage/media.service';
import { MembershipService } from '../../membership.service';
import { ProfessionalLinkService } from '../../professional-link.service';
import { CommunityAgendaService } from '../agenda.service';
import { AgendaAdminService } from '../agenda-admin.service';
import { localInstant } from '../agenda-rules';

describe('revisão PR #506: regras puras', () => {
  it.each([
    ['America/New_York', '2026-03-08', 19 * 60, '2026-03-08T23:00:00.000Z'],
    ['America/New_York', '2026-11-01', 19 * 60, '2026-11-02T00:00:00.000Z'],
    ['America/Santiago', '2026-09-06', 19 * 60, '2026-09-06T22:00:00.000Z'],
    ['America/Santiago', '2026-04-05', 19 * 60, '2026-04-05T23:00:00.000Z'],
  ])('localInstant no dia da troca de horário (%s %s)', (tz, ymd, min, iso) => {
    expect(localInstant(ymd, min, tz).toISOString()).toBe(iso);
  });
});

describe('revisão PR #506: integração', () => {
  const prisma = new PrismaService();
  const notifications = {
    notify: (_u: readonly string[], _n: Notice) => undefined,
    notifyGrouped: () => undefined,
  } as unknown as NotificationService;
  const media = {
    viewOrNull: async (f: { id: string } | null) =>
      f ? { id: f.id, url: `https://cdn/${f.id}` } : null,
    resolveForGroup: async () => {
      throw new NotFoundException('File not found');
    },
  } as unknown as MediaService;
  const agora = new Date('2026-12-02T15:00:00Z');
  const agenda = new CommunityAgendaService(prisma, media);
  const admin = new AgendaAdminService(prisma, notifications, media);
  agenda.clock = () => agora;
  admin.clock = () => agora;
  const stamp = `r506-${Date.now()}`;
  const users: string[] = [];
  const groups: string[] = [];
  let n = 0;

  async function pessoa(nome: string) {
    n += 1;
    const u = await prisma.user.create({
      data: { logtoSub: `${stamp}-${n}`, email: `${stamp}-${n}@test.local`, name: nome },
    });
    users.push(u.id);
    return u.id;
  }

  async function grupo() {
    const dono = await pessoa('Dona');
    n += 1;
    const g = await prisma.group.create({
      data: {
        type: 'SPONSORED',
        name: `G ${stamp} ${n}`,
        slug: `${stamp}-${n}`,
        ownerId: dono,
        timezone: 'America/Sao_Paulo',
      },
    });
    groups.push(g.id);
    await prisma.groupMembership.create({
      data: { groupId: g.id, userId: dono, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
    });
    const add = async (nome: string, role: 'MEMBER' | 'RECEPTION', foto = false) => {
      const id = await pessoa(nome);
      await prisma.groupMembership.create({
        data: {
          groupId: g.id,
          userId: id,
          role,
          status: 'ACTIVE',
          joinedAt: new Date(),
          agendaShowPhoto: foto,
        },
      });
      return id;
    };
    const aula = await admin.createClass(dono, g.id, {
      title: 'Funcional',
      modality: 'Funcional',
      weekdays: [3, 5],
      startMinute: 19 * 60,
      durationMin: 60,
      activeFrom: '2026-11-30',
      publish: true,
    });
    return { groupId: g.id, add, aula };
  }

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: groups } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  it('a equipe nunca vê nomes de quem marcou "Vou" (PERMISSIONS.md, ADR 042)', async () => {
    const { groupId, add, aula } = await grupo();
    const recepcao = await add('Recepção', 'RECEPTION');
    const key = `c.${aula.id}.2026-12-02`;
    for (const nome of ['Ana', 'Bia', 'Caio', 'Duda', 'Edu']) {
      const id = await add(nome, 'MEMBER', true);
      await agenda.setInterest(id, groupId, key);
    }
    const visto = await agenda.detail(recepcao, groupId, key);
    expect(visto.going.count).toBe(5);
    // Defeito: a recepção (equipe) recebe o nome de cada pessoa que vai.
    expect(visto.going.avatars).toEqual([]);
    expect(JSON.stringify(visto.going)).not.toMatch(/Ana|Bia|Caio|Duda|Edu/);
  });

  it('sair e voltar não ressuscita o "Vou" nem a foto (DATA_RETENTION.md)', async () => {
    const memberships = new MembershipService(
      prisma,
      new ProfessionalLinkService(prisma),
      notifications,
    );
    const { groupId, add, aula } = await grupo();
    const key = `c.${aula.id}.2026-12-04`;
    const ana = await add('Ana2', 'MEMBER');
    await agenda.setPreferences(ana, groupId, { showPhoto: true });
    await agenda.setInterest(ana, groupId, key);
    await memberships.leave(ana, groupId);
    await prisma.$transaction(
      await memberships.activationOps({
        groupId,
        userId: ana,
        role: 'MEMBER',
        consent: { scopes: [], statsOptIn: false },
        at: new Date(),
      }),
    );
    const visto = await agenda.detail(ana, groupId, key);
    // Defeito: o "Vou" de antes da saída volta a valer (conta, lembrete, foto).
    expect(visto.interested).toBe(false);
    expect(visto.preferences.showPhoto).toBe(false);
  });
  it('groupId que não é id (vindo do MCP) é 404, não 500', async () => {
    const ana = await pessoa('Ana3');
    await expect(agenda.list(ana, 'não-é-uuid', {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      agenda.setInterest(ana, "x' or 1=1", `e.${'1'.repeat(8)}-1111-4111-8111-111111111111`),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('mudar o horário de todas não avisa quem marcou Vou numa aula já cancelada', async () => {
    const avisos: { userIds: string[] }[] = [];
    const notif = {
      notify: (u: readonly string[]) => void avisos.push({ userIds: [...u] }),
    } as unknown as NotificationService;
    const adm = new AgendaAdminService(prisma, notif, media);
    adm.clock = () => agora;
    const { groupId, add, aula } = await grupo();
    const dona = (await prisma.group.findUniqueOrThrow({ where: { id: groupId } })).ownerId;
    const ana = await add('Ana4', 'MEMBER');
    const bia = await add('Bia4', 'MEMBER');
    await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-02`);
    await agenda.setInterest(bia, groupId, `c.${aula.id}.2026-12-04`);
    await adm.cancelOccurrence(dona, groupId, `c.${aula.id}.2026-12-02`, { reason: 'x' });
    avisos.length = 0;
    await adm.updateClass(dona, groupId, aula.id, { startMinute: 18 * 60 });
    expect(avisos.flatMap((a) => a.userIds)).toEqual([bia]);
  });
});
