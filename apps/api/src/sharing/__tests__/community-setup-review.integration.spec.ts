import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  ChallengeMetric,
  GroupKind,
  GroupRole,
  GroupType,
  JoinPolicy,
  MembershipStatus,
  PostPolicy,
} from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import type { EmailService } from '../../notifications/email.service';
import type { Notice, NotificationService } from '../../notifications/notification.service';
import { silentNotifications } from '../../notifications/__tests__/silent-notifications';
import { DailyAdherenceService } from '../../nutrition/daily-adherence.service';
import { addDaysIso, todayInTz } from '../../progress/helpers/date-tz';
import { ScoreboardService } from '../../social/scoreboard.service';
import { ChallengeService } from '../challenge.service';
import { CommunitySetupService } from '../community-setup.service';
import { GroupService } from '../group.service';
import { InviteService } from '../invite.service';
import { MembershipService } from '../membership.service';
import { ProfessionalLinkService } from '../professional-link.service';

/**
 * O que a migration `20261127100000_community_setup` faz com as comunidades que
 * já existem, rodado de verdade (o SQL do arquivo), mas só na comunidade do
 * teste: cada UPDATE do backfill ganha `g."id" = $1` no WHERE.
 */
function migrationBackfill(): string[] {
  const sql = readFileSync(
    join(
      __dirname,
      '../../../../../packages/db/prisma/migrations/20261127100000_community_setup/migration.sql',
    ),
    'utf8',
  );
  const statements = sql
    .split(';')
    .map((s) =>
      s
        .split('\n')
        .filter((l) => !l.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((s) => s.startsWith('UPDATE "Group" g'));
  if (statements.length === 0) throw new Error('o backfill da migration sumiu');
  return statements.map((s) => {
    if (!/\bWHERE\b/.test(s)) throw new Error(`UPDATE do backfill sem WHERE: ${s}`);
    return s.replace(/\bWHERE\b/, 'WHERE g."id" = $1 AND');
  });
}

/**
 * Achados da revisão do PR #500 (#372): a comunidade antiga segue ativa, o
 * guia dispensado não prende, convite recusado, revogado ou vencido não conta
 * como passo feito, a recusa só avisa a equipe atual, e o subtipo some quando
 * a comunidade vira social.
 */
describe('primeiros passos da comunidade: revisão (#372, integração)', () => {
  const prisma = new PrismaService();
  const links = new ProfessionalLinkService(prisma);
  const groups = new GroupService(prisma, links, []);
  const setup = new CommunitySetupService(prisma);
  const avisos: { to: string[]; notice: Notice }[] = [];
  const notifications = {
    ...silentNotifications,
    notify: (to: string[], notice: Notice) => {
      avisos.push({ to, notice });
    },
  } as unknown as NotificationService;
  const challenges = new ChallengeService(
    prisma,
    new ScoreboardService(prisma, new DailyAdherenceService(prisma)),
    notifications,
  );
  const memberships = new MembershipService(prisma, links, silentNotifications);
  const email = { send: async () => true } as unknown as EmailService;
  const config = {
    get: (k: string) =>
      k === 'INVITE_LINK_SECRET' ? 'segredo-de-teste-do-link-372-revisao' : 'https://fatia.test/',
  } as unknown as ConfigService;
  const invites = new InviteService(prisma, memberships, email, config, notifications);

  const stamp = `t372r-${Date.now()}`;
  const usuarios: string[] = [];
  const grupos: string[] = [];
  let n = 0;

  async function pessoa(nome: string, mail?: string) {
    n += 1;
    const x = await prisma.user.create({
      data: { logtoSub: `${stamp}-${n}`, email: mail ?? `${stamp}-${n}@test.local`, name: nome },
    });
    usuarios.push(x.id);
    return x.id;
  }

  async function criar(owner: string, kind?: GroupKind, type: GroupType = GroupType.SPONSORED) {
    const g = await groups.create(owner, {
      type,
      kind,
      name: 'Academia Revisão',
      slug: `${stamp}-${grupos.length}`,
    });
    grupos.push(g.id);
    return g.id;
  }

  async function entrar(groupId: string, userId: string, role: GroupRole) {
    await prisma.groupMembership.create({
      data: { groupId, userId, role, status: MembershipStatus.ACTIVE, joinedAt: new Date() },
    });
  }

  async function backfill(groupId: string) {
    for (const s of migrationBackfill()) await prisma.$executeRawUnsafe(s, groupId);
  }

  const tokenOf = (url: string) => new URL(url).pathname.replace(/^\/c\//, '');

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: grupos } } });
    await prisma.user.deleteMany({ where: { id: { in: usuarios } } });
    await prisma.$disconnect();
  });

  describe('comunidade ativa', () => {
    it('a antiga e cheia (5+ membros) sai da migration com todos os passos feitos', async () => {
      const dono = await pessoa('Dono Antigo');
      const id = await criar(dono, GroupKind.GYM);
      await entrar(id, await pessoa('Pro'), GroupRole.PROFESSIONAL);
      for (let i = 0; i < 5; i++) await entrar(id, await pessoa(`Aluno ${i}`), GroupRole.MEMBER);
      const hoje = todayInTz('America/Sao_Paulo');
      await challenges.create(dono, id, {
        title: 'Desafio antigo',
        metric: ChallengeMetric.ACTIVE_DAYS,
        startDate: hoje,
        endDate: addDaysIso(hoje, 29),
        notify: false,
      });
      await backfill(id);

      expect((await setup.firstSteps(dono, id)).active).toBe(true);
      // "Repetir o guia" numa academia cheia não a devolve à "Demonstração".
      const repetido = await setup.setGuide(dono, id, true);
      expect(repetido).toMatchObject({ complete: true, done: 9, total: 9 });
      expect((await setup.firstSteps(dono, id)).active).toBe(true);
    });

    it('a antiga pequena sai com a marca feita e o guia fechado', async () => {
      const dono = await pessoa('Dono Pequeno');
      const id = await criar(dono, GroupKind.GYM);
      for (let i = 0; i < 4; i++) await entrar(id, await pessoa(`Aluna ${i}`), GroupRole.MEMBER);
      await backfill(id);
      const s = await setup.get(dono, id);
      expect(s).toMatchObject({ brandPending: false, visible: false, complete: false });
    });

    it('fechar o guia incompleto conta como "já sei usar": ativa', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, GroupKind.GYM);
      expect((await setup.firstSteps(dono, id)).active).toBe(false);
      await setup.setGuide(dono, id, false);
      expect((await setup.firstSteps(dono, id)).active).toBe(true);
      // Repetir o guia volta ao checklist: ativa de novo quando completar.
      await setup.setGuide(dono, id, true);
      expect((await setup.firstSteps(dono, id)).active).toBe(false);
    });

    it('a entrada ou quem posta já mudados marcam "Entrada e quem posta" pelo dado', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, GroupKind.GYM);
      const acesso = async () => (await setup.get(dono, id)).items.find((i) => i.key === 'ACCESS');
      expect(await acesso()).toEqual({ key: 'ACCESS', done: false, auto: false });
      // Mudado fora do "Salvar" do painel (o MCP, o app antigo): o dado mostra.
      await prisma.group.update({ where: { id }, data: { joinPolicy: JoinPolicy.OPEN } });
      expect(await acesso()).toEqual({ key: 'ACCESS', done: true, auto: true });
      await prisma.group.update({
        where: { id },
        data: { joinPolicy: JoinPolicy.APPROVAL, postPolicy: PostPolicy.TEAM_ONLY },
      });
      expect(await acesso()).toEqual({ key: 'ACCESS', done: true, auto: true });
    });
  });

  describe('convite que conta como passo feito', () => {
    it('o único convite de equipe foi recusado: "Convidar a equipe" não fica feito', async () => {
      const dono = await pessoa('Dono');
      const mail = `${stamp}-helena@test.local`;
      const helena = await pessoa('Helena', mail);
      const id = await criar(dono, GroupKind.GYM);
      const { url } = await invites.create(dono, id, { role: GroupRole.PROFESSIONAL, email: mail });
      await invites.decline(helena, tokenOf(url));
      const s = await setup.get(dono, id);
      expect(s.items.find((i) => i.key === 'TEAM')).toEqual({
        key: 'TEAM',
        done: false,
        auto: false,
      });
    });

    it('convite de equipe revogado também não conta', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, GroupKind.GYM);
      const { invite } = await invites.create(dono, id, {
        role: GroupRole.PROFESSIONAL,
        maxUses: 1,
      });
      await invites.revoke(dono, id, invite.id);
      const s = await setup.get(dono, id);
      expect(s.items.find((i) => i.key === 'TEAM')!.done).toBe(false);
    });

    it('convite de membro revogado ou vencido não conta; o usado conta', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, GroupKind.GYM);
      const membros = async () =>
        (await setup.get(dono, id)).items.find((i) => i.key === 'MEMBERS')!;
      const { invite } = await invites.create(dono, id, { role: GroupRole.MEMBER, label: 'QR' });
      expect((await membros()).done).toBe(true);
      await invites.revoke(dono, id, invite.id);
      expect((await membros()).done).toBe(false);

      const vencido = await invites.create(dono, id, { role: GroupRole.MEMBER, label: 'Insta' });
      await prisma.groupInvite.update({
        where: { id: vencido.invite.id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      expect((await membros()).done).toBe(false);

      // Usado e depois vencido: alguém entrou por ele, o passo foi feito.
      await prisma.groupInvite.update({ where: { id: vencido.invite.id }, data: { uses: 1 } });
      expect(await membros()).toEqual({ key: 'MEMBERS', done: true, auto: true });
    });

    it('convite de equipe por link não se recusa: a API responde 404', async () => {
      const dono = await pessoa('Dono');
      const pro = await pessoa('Pro link');
      const id = await criar(dono, GroupKind.GYM);
      const { url } = await invites.create(dono, id, {
        role: GroupRole.PROFESSIONAL,
        maxUses: 1,
      });
      const preview = await invites.preview(tokenOf(url));
      expect(preview.role).toBe(GroupRole.PROFESSIONAL);
      expect(preview.emailBound).toBe(false);
      await expect(invites.decline(pro, tokenOf(url))).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('a recusa não avisa quem convidou e já saiu da equipe', async () => {
    const dono = await pessoa('Dono');
    const admin = await pessoa('Admin que saiu');
    const mail = `${stamp}-carla@test.local`;
    const carla = await pessoa('Carla', mail);
    const id = await criar(dono, GroupKind.GYM);
    await entrar(id, admin, GroupRole.ADMIN);
    const { url } = await invites.create(admin, id, { role: GroupRole.MEMBER, email: mail });
    await prisma.groupMembership.update({
      where: { groupId_userId: { groupId: id, userId: admin } },
      data: { status: MembershipStatus.REMOVED },
    });
    avisos.length = 0;
    await invites.decline(carla, tokenOf(url));
    const recusa = avisos.find((a) => a.notice.title.startsWith('Convite recusado'));
    expect(recusa?.to).toEqual([dono]);
  });

  describe('o subtipo na troca de tipo', () => {
    it('a patrocinada de personal que vira social perde o kind', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, GroupKind.COACH);
      await groups.update(dono, id, { type: GroupType.SOCIAL });
      const g = await prisma.group.findUniqueOrThrow({ where: { id } });
      expect(g.kind).toBeNull();
    });

    it('de volta a patrocinada sem kind: sem "Equipamentos"; com o kind escolhido, volta', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, undefined, GroupType.SOCIAL);
      await groups.update(dono, id, { type: GroupType.SPONSORED });
      let s = await setup.get(dono, id);
      expect(s.kind).toBeNull();
      expect(s.items.map((i) => i.key)).not.toContain('EQUIPMENT');

      await groups.update(dono, id, { kind: GroupKind.GYM });
      s = await setup.get(dono, id);
      expect(s.kind).toBe(GroupKind.GYM);
      expect(s.items.map((i) => i.key)).toContain('EQUIPMENT');
    });

    it('kind só na patrocinada', async () => {
      const dono = await pessoa('Dono');
      const id = await criar(dono, undefined, GroupType.SOCIAL);
      await expect(groups.update(dono, id, { kind: GroupKind.GYM })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        groups.update(dono, id, { type: GroupType.SOCIAL, kind: GroupKind.COACH }),
      ).rejects.toBeInstanceOf(BadRequestException);
      // Na mesma chamada, virar patrocinada e escolher o subtipo.
      await groups.update(dono, id, { type: GroupType.SPONSORED, kind: GroupKind.COACH });
      const g = await prisma.group.findUniqueOrThrow({ where: { id } });
      expect(g).toMatchObject({ type: GroupType.SPONSORED, kind: GroupKind.COACH });
    });
  });
});
