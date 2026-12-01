import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { CheckpointPurgeService } from '../../chat/checkpoint-purge.service';
import type { LogtoManagementService } from '../../auth/logto-management.service';
import { silentNotifications } from '../../notifications/__tests__/silent-notifications';
import { RESERVED_SLUGS } from '../../sharing/community-setup';
import { MembershipService } from '../../sharing/membership.service';
import { AccountService } from '../../users/account.service';
import { PrismaService } from '../../common/prisma.service';
import { CommunitySetupService } from '../../sharing/community-setup.service';
import { GroupService } from '../../sharing/group.service';
import { hashInviteToken } from '../../sharing/invite.service';
import { ProfessionalLinkService } from '../../sharing/professional-link.service';
import { CommunityPageService, PUBLIC_NOT_FOUND } from '../community-page.service';

/**
 * Página pública da comunidade e estado do convite (#416). Tudo que sai daqui
 * é lido sem login: o teste prova que só sai o que a comunidade publicou.
 */
describe('página pública da comunidade (integração)', () => {
  const prisma = new PrismaService();
  const groups = new GroupService(prisma, new ProfessionalLinkService(prisma), []);
  const page = new CommunityPageService(prisma);
  const setup = new CommunitySetupService(prisma);
  const memberships = new MembershipService(
    prisma,
    new ProfessionalLinkService(prisma),
    silentNotifications,
  );
  const account = new AccountService(
    prisma,
    {} as LogtoManagementService,
    {} as CheckpointPurgeService,
  );

  const stamp = `t416-${Date.now()}`;
  const users: string[] = [];
  const grupos: string[] = [];
  let n = 0;

  async function pessoa(nome: string) {
    n += 1;
    const u = await prisma.user.create({
      data: { logtoSub: `${stamp}-${n}`, email: `${stamp}-${n}@test.local`, name: nome },
    });
    users.push(u.id);
    return u.id;
  }

  async function comunidade(opts: { visibility: 'PUBLIC' | 'PRIVATE'; members?: number }) {
    const dono = await pessoa('Bruno Dono');
    const g = await groups.create(dono, {
      type: 'SPONSORED',
      name: 'Academia Demo',
      slug: `${stamp}-${n}`,
      joinPolicy: 'OPEN',
      visibility: opts.visibility,
      description: 'Musculação e corrida',
    });
    grupos.push(g.id);
    const add = async (nome: string, role: 'MEMBER' | 'PROFESSIONAL', publicProfile = false) => {
      const id = await pessoa(nome);
      await prisma.groupMembership.create({
        data: {
          groupId: g.id,
          userId: id,
          role,
          status: 'ACTIVE',
          joinedAt: new Date(),
          publicProfile,
          joinVia: 'PAGE',
        },
      });
      return id;
    };
    const helena = await add('Helena Personal', 'PROFESSIONAL', true);
    const marina = await add('Marina Nutri', 'PROFESSIONAL', false);
    const alunos: string[] = [];
    for (let i = 0; i < (opts.members ?? 1); i += 1) alunos.push(await add(`Aluna ${i}`, 'MEMBER'));
    return { dono, helena, marina, aluna: alunos[0], groupId: g.id, slug: g.slug };
  }

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: grupos } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  describe('vitrine por slug', () => {
    it('devolve só os campos públicos e a equipe que aceitou aparecer', async () => {
      const c = await comunidade({ visibility: 'PUBLIC', members: 5 });
      const v = await page.findPublic(c.slug);
      expect(v.name).toBe('Academia Demo');
      expect(v.entry).toBe('open');
      expect(v.team).toEqual([{ name: 'Helena Personal', role: 'PROFESSIONAL' }]);
      // 3 da equipe e 5 alunos: passa do limiar.
      expect(v.members).toBe(8);
      const json = JSON.stringify(v);
      expect(json).not.toContain('Aluna');
      expect(json).not.toContain('Marina');
      expect(json).not.toContain(c.groupId);
      expect(json).not.toContain('@test.local');
    });

    it('esconde o número de membros abaixo de 5 (MIN_CELL)', async () => {
      const c = await comunidade({ visibility: 'PUBLIC', members: 0 });
      // dono e duas profissionais: 3 pessoas.
      expect((await page.findPublic(c.slug)).members).toBeNull();
    });

    it('privada, inexistente e demo respondem igual', async () => {
      const priv = await comunidade({ visibility: 'PRIVATE' });
      const erros = await Promise.all(
        [priv.slug, `${stamp}-nao-existe`].map((s) => page.findPublic(s).catch((e: unknown) => e)),
      );
      for (const e of erros) {
        expect(e).toBeInstanceOf(NotFoundException);
        expect((e as NotFoundException).message).toBe(PUBLIC_NOT_FOUND);
      }
      const demo = await comunidade({ visibility: 'PUBLIC' });
      await prisma.group.update({
        where: { id: demo.groupId },
        data: { isDemo: true, demoOwnerId: demo.dono },
      });
      await expect(page.findPublic(demo.slug)).rejects.toThrow(PUBLIC_NOT_FOUND);
    });

    it('mostra o desafio em andamento sem número de participantes e nunca o de foto', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      const now = Date.now();
      const base = {
        groupId: c.groupId,
        startsAt: new Date(now - 86_400_000),
        endsAt: new Date(now + 6 * 86_400_000),
        timezone: 'America/Sao_Paulo',
      };
      await prisma.groupChallenge.create({
        data: { ...base, title: 'Foto do prato', metric: 'ACTIVE_DAYS', kind: 'PHOTO' },
      });
      await prisma.groupChallenge.create({
        data: { ...base, title: 'Semana ativa', metric: 'ACTIVE_DAYS' },
      });
      const v = await page.findPublic(c.slug);
      expect(v.challenge?.title).toBe('Semana ativa');
      expect(v.challenge).not.toHaveProperty('participants');
      expect(v.challengesActive).toBe(1);
    });
  });

  describe('visitas', () => {
    it('conta uma vez por visitante por dia e nada na privada', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      await page.recordVisit(c.slug, '1.1.1.1', 'Firefox');
      await page.recordVisit(c.slug, '1.1.1.1', 'Firefox');
      await page.recordVisit(c.slug, '2.2.2.2', 'Firefox');
      const priv = await comunidade({ visibility: 'PRIVATE' });
      await expect(page.recordVisit(priv.slug, '1.1.1.1', 'x')).resolves.toBeUndefined();
      await expect(page.recordVisit(`${stamp}-nada`, '1.1.1.1', 'x')).resolves.toBeUndefined();

      const dias = await prisma.groupPageVisitDay.findMany({
        where: { groupId: { in: [c.groupId, priv.groupId] } },
      });
      expect(dias.map((d) => [d.groupId, d.count])).toEqual([[c.groupId, 2]]);
    });
  });

  describe('visitas sem inflar (revisão #508)', () => {
    it('o mesmo IP no mesmo dia conta uma vez, troque ou não o User-Agent', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      for (let i = 0; i < 25; i += 1) await page.recordVisit(c.slug, '203.0.113.9', `bot/${i}`);
      const row = await prisma.groupPageVisitDay.findFirst({ where: { groupId: c.groupId } });
      expect(row?.count).toBe(1);
    });
  });

  describe('"aparecer na página" e LGPD (revisão #508)', () => {
    it('sair da comunidade zera o publicProfile', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      await memberships.leave(c.helena, c.groupId);
      const m = await prisma.groupMembership.findUniqueOrThrow({
        where: { groupId_userId: { groupId: c.groupId, userId: c.helena } },
      });
      expect(m.publicProfile).toBe(false);
    });

    it('a exportação LGPD inclui o publicProfile', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      const dump = await account.exportData(c.helena);
      expect(JSON.stringify(dump)).toContain('"publicProfile"');
    });
  });

  describe('faixa da equipe', () => {
    it('o dono e a profissional leem visitas e entradas; membro e quem é de fora, não', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      await page.recordVisit(c.slug, '9.9.9.9', 'Chrome');
      const s = await page.staffView(c.dono, c.slug);
      expect(s.visits30d).toBe(1);
      // Helena, Marina e a aluna entraram pela página.
      expect(s.joins30d).toBe(3);
      expect(s.checklist.map((i) => i.key)).toEqual([
        'cover',
        'description',
        'public',
        'entry',
        'content',
      ]);
      await expect(page.staffView(c.helena, c.slug)).resolves.toMatchObject({ visits30d: 1 });

      const fora = await pessoa('Fora');
      await expect(page.staffView(c.aluna, c.slug)).rejects.toBeInstanceOf(NotFoundException);
      await expect(page.staffView(fora, c.slug)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('só a equipe liga o "aparecer na página", e só a própria', async () => {
      const c = await comunidade({ visibility: 'PUBLIC' });
      await page.setPublicProfile(c.marina, c.groupId, true);
      expect((await page.findPublic(c.slug)).team.map((t) => t.name)).toContain('Marina Nutri');
      await expect(page.setPublicProfile(c.aluna, c.groupId, true)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      const fora = await pessoa('Fora');
      await expect(page.setPublicProfile(fora, c.groupId, true)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('estado do convite', () => {
    async function convite(groupId: string, data: Record<string, unknown> = {}) {
      const token = randomBytes(32).toString('base64url');
      await prisma.groupInvite.create({
        data: { groupId, tokenHash: hashInviteToken(token), role: 'MEMBER', ...data },
      });
      return token;
    }

    it('diz o motivo e o slug só quando a comunidade é pública', async () => {
      const pub = await comunidade({ visibility: 'PUBLIC' });
      const priv = await comunidade({ visibility: 'PRIVATE' });
      const ontem = new Date(Date.now() - 86_400_000);

      expect(await page.inviteState(await convite(pub.groupId))).toEqual({
        state: 'valid',
        publicSlug: pub.slug,
        publicName: 'Academia Demo',
      });
      expect(await page.inviteState(await convite(pub.groupId, { expiresAt: ontem }))).toEqual({
        state: 'expired',
        publicSlug: pub.slug,
        publicName: 'Academia Demo',
      });
      expect(await page.inviteState(await convite(priv.groupId, { revokedAt: ontem }))).toEqual({
        state: 'revoked',
        publicSlug: null,
        publicName: null,
      });
      expect(await page.inviteState(await convite(priv.groupId, { maxUses: 1, uses: 1 }))).toEqual({
        state: 'used',
        publicSlug: null,
        publicName: null,
      });
      expect(await page.inviteState(randomBytes(32).toString('base64url'))).toEqual({
        state: 'invalid',
        publicSlug: null,
        publicName: null,
      });
      expect(await page.inviteState('curto')).toEqual({
        state: 'invalid',
        publicSlug: null,
        publicName: null,
      });
    });
  });

  describe('slugs reservados', () => {
    it('não cria comunidade com o endereço de uma página do site', async () => {
      const dono = await pessoa('Dono');
      await expect(
        groups.create(dono, { type: 'SOCIAL', name: 'Planos', slug: 'planos' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('toda rota de primeiro nível da web está nos reservados (revisão #508)', () => {
      const app = join(__dirname, '../../../../web/src/app');
      const segs = new Set<string>();
      const walk = (dir: string) => {
        for (const e of readdirSync(dir)) {
          const p = join(dir, e);
          if (!statSync(p).isDirectory() || e.startsWith('__') || e.startsWith('[')) continue;
          if (e.startsWith('(')) walk(p);
          else segs.add(e.replace(/^\./, ''));
        }
      };
      walk(app);
      expect([...segs].filter((x) => !RESERVED_SLUGS.has(x)).sort()).toEqual([]);
    });

    it('a sugestão do slug pula os reservados', async () => {
      const r = await setup.slugCheck('Ajuda');
      expect(r.slug).not.toBe('ajuda');
      expect(r.taken).toBe(true);
    });
  });
});
