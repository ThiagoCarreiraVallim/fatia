import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { HabitFrequency, HabitKind, ReminderKind } from '@fatia/db';
import { PrismaService } from '../../common/prisma.service';
import { HabitService } from '../../habits/habit.service';
import type { NotificationService } from '../../notifications/notification.service';
import { addDaysIso, todayInTz } from '../../progress/helpers/date-tz';
import type { MediaService } from '../../storage/media.service';
import { AccessAuditService } from '../access-audit.service';
import { signCheckinToken } from '../checkin-token';
import { CheckinService, INVALID_QR } from '../checkin.service';
import { GroupHabitService, HABIT_CONSISTENCY_ACTION } from '../group-habit.service';
import { ProfessionalAccessService } from '../professional-access.service';

/**
 * Hábitos e check-in por QR (#390), no Postgres real.
 *
 * O roteiro é o critério de pronto: a recepção abre o QR, a Ana lê e vê
 * "Visita registrada, 1ª no mês"; a Helena manda "Alongar 10 min" a quatro
 * alunos, a Ana aceita, marca em um toque e a tabela da Helena mostra a
 * constância só de quem liberou Hábitos. Todo id que chega pelo corpo ou pela
 * URL é amarrado à pessoa ou à comunidade.
 */
describe('hábitos e check-in (#390, banco real)', () => {
  const prisma = new PrismaService();
  const notify = jest.fn();
  const notifications = { notify } as unknown as NotificationService;
  const access = new ProfessionalAccessService(prisma, new AccessAuditService(prisma));
  const habits = new HabitService(prisma);
  const team = new GroupHabitService(prisma, access, notifications);
  const media = { viewOrNull: async () => null } as unknown as MediaService;
  const config = { get: () => 'https://fat.ia.br' } as unknown as ConfigService;
  const checkins = new CheckinService(prisma, media, config);

  const TZ = 'America/Sao_Paulo';
  const stamp = `hab-${Date.now()}`;
  const criados: string[] = [];
  const grupos: string[] = [];
  const u: Record<string, string> = {};
  const m: Record<string, string> = {};
  let g = '';
  let g2 = '';
  let n = 0;
  const ctx = (k: string) => ({ userId: u[k]!, timezone: TZ });

  async function pessoa(k: string) {
    n += 1;
    const user = await prisma.user.create({
      data: { logtoSub: `${stamp}-${n}`, email: `${stamp}-${n}@test.local`, name: k, timezone: TZ },
    });
    criados.push(user.id);
    u[k] = user.id;
  }

  beforeAll(async () => {
    for (const k of ['bruno', 'helena', 'rita', 'ana', 'carla', 'diego', 'eva', 'fora']) {
      await pessoa(k);
    }
    g = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'Academia Demo', slug: `${stamp}-g`, ownerId: u.bruno! },
      })
    ).id;
    g2 = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'Outra', slug: `${stamp}-g2`, ownerId: u.fora! },
      })
    ).id;
    grupos.push(g, g2);
    await prisma.groupMembership.createMany({
      data: [
        { groupId: g, userId: u.bruno!, role: 'OWNER', status: 'ACTIVE' },
        { groupId: g, userId: u.helena!, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId: g, userId: u.rita!, role: 'RECEPTION', status: 'ACTIVE' },
        { groupId: g, userId: u.ana!, role: 'MEMBER', status: 'ACTIVE' },
        { groupId: g, userId: u.carla!, role: 'MEMBER', status: 'ACTIVE' },
        { groupId: g, userId: u.diego!, role: 'MEMBER', status: 'ACTIVE' },
        { groupId: g, userId: u.eva!, role: 'MEMBER', status: 'ACTIVE' },
        { groupId: g2, userId: u.fora!, role: 'OWNER', status: 'ACTIVE' },
      ],
    });
    for (const k of ['ana', 'carla', 'diego', 'eva', 'helena', 'rita']) {
      m[k] = (
        await prisma.groupMembership.findUniqueOrThrow({
          where: { groupId_userId: { groupId: g, userId: u[k]! } },
        })
      ).id;
    }
    // Ana e Diego liberam Hábitos para a Helena; Carla libera só Treino; Eva não tem vínculo.
    await prisma.professionalLink.createMany({
      data: [
        { subjectUserId: u.ana!, professionalId: u.helena!, groupId: g, scopes: ['HABITS'] },
        { subjectUserId: u.carla!, professionalId: u.helena!, groupId: g, scopes: ['WORKOUT'] },
        { subjectUserId: u.diego!, professionalId: u.helena!, groupId: g, scopes: ['HABITS'] },
      ],
    });
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: grupos } } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  describe('hábitos da pessoa', () => {
    it('cria, marca em um toque, desfaz e vê a semana', async () => {
      const h = await habits.create(ctx('ana'), {
        name: 'Ler',
        kind: HabitKind.DURATION,
        target: 15,
        frequency: HabitFrequency.DAILY,
        reminderTime: '21:00',
      });
      expect(h).toMatchObject({ targetLabel: '15 min', reminder: { time: '21:00' } });
      const hoje = todayInTz(TZ);
      expect((await habits.log(ctx('ana'), h.id, hoje, 10)).today.done).toBe(false);
      expect((await habits.log(ctx('ana'), h.id, hoje, 15)).today).toMatchObject({
        done: true,
        value: 15,
      });
      const dia = await habits.today(ctx('ana'));
      expect(dia.items.map((i) => i.id)).toContain(h.id);
      expect(dia.done).toBeGreaterThanOrEqual(1);
      expect((await habits.log(ctx('ana'), h.id, hoje, 0)).today.value).toBe(0);
      const lembrete = await prisma.reminder.findFirst({ where: { habitId: h.id } });
      expect(lembrete).toMatchObject({ kind: ReminderKind.HABIT, times: [21 * 60] });
      await habits.remove(ctx('ana'), h.id);
      expect(await prisma.reminder.count({ where: { habitId: h.id } })).toBe(0);
    });

    it('não marca dia que não chegou nem longe demais no passado', async () => {
      const h = await habits.create(ctx('ana'), {
        name: 'Meditar',
        kind: HabitKind.BOOLEAN,
        frequency: HabitFrequency.DAILY,
      });
      const hoje = todayInTz(TZ);
      await expect(habits.log(ctx('ana'), h.id, addDaysIso(hoje, 1), 1)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(habits.log(ctx('ana'), h.id, addDaysIso(hoje, -31), 1)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await habits.remove(ctx('ana'), h.id);
    });

    it('o hábito de outra pessoa responde como inexistente', async () => {
      const h = await habits.create(ctx('carla'), {
        name: 'Caminhar',
        kind: HabitKind.BOOLEAN,
        frequency: HabitFrequency.DAILY,
      });
      const hoje = todayInTz(TZ);
      await expect(habits.log(ctx('ana'), h.id, hoje, 1)).rejects.toBeInstanceOf(NotFoundException);
      await expect(habits.update(ctx('ana'), h.id, { name: 'x' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(habits.remove(ctx('ana'), h.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(habits.accept(ctx('ana'), h.id)).rejects.toBeInstanceOf(NotFoundException);
      expect(await prisma.habit.count({ where: { id: h.id } })).toBe(1);
      await habits.remove(ctx('carla'), h.id);
    });
  });

  describe('hábitos da equipe', () => {
    let tplId = '';

    it('a recepção e o membro não montam nem mandam hábito', async () => {
      const input = { name: 'Alongar', kind: HabitKind.BOOLEAN, frequency: HabitFrequency.DAILY };
      await expect(team.create(u.rita!, g, input)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(team.create(u.ana!, g, input)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(team.create(u.fora!, g, input)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('a Helena manda "Alongar 10 min" a quem acompanha; quem não tem vínculo barra o lote', async () => {
      const tpl = await team.create(u.helena!, g, {
        name: 'Alongar',
        kind: HabitKind.DURATION,
        target: 10,
        frequency: HabitFrequency.TIMES_PER_WEEK,
        timesPerWeek: 3,
        reminderTime: '19:00',
      });
      tplId = tpl.id;
      // Eva não tem vínculo com a Helena: o lote inteiro não sai.
      await expect(team.send(u.helena!, g, tplId, [m.ana!, m.eva!])).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(await prisma.habit.count({ where: { fromTemplateId: tplId } })).toBe(0);
      // Modelo de outra comunidade pela URL desta: inexistente.
      await expect(team.send(u.fora!, g2, tplId, [m.ana!])).rejects.toBeInstanceOf(
        NotFoundException,
      );

      notify.mockClear();
      const r = await team.send(u.helena!, g, tplId, [m.ana!, m.carla!, m.diego!]);
      expect(r).toEqual({ sent: 3, skipped: 0 });
      expect(notify).toHaveBeenCalledTimes(1);
      // O nome do hábito não vai para a tela bloqueada.
      expect(JSON.stringify(notify.mock.calls[0])).not.toContain('Alongar');
      // Mandar de novo não duplica.
      expect(await team.send(u.helena!, g, tplId, [m.ana!])).toEqual({ sent: 0, skipped: 1 });
    });

    it('a Ana aceita com ajuste, a Carla recusa, o Diego nem abre', async () => {
      const ana = await habits.today(ctx('ana'));
      const pendente = ana.pending.find((p) => p.name === 'Alongar')!;
      expect(pendente.from).toMatchObject({ name: 'helena', community: 'Academia Demo' });
      expect(pendente.suggestedReminderTime).toBe('19:00');
      await habits.markPendingSeen(u.ana!);
      // Pendente não se marca.
      await expect(habits.log(ctx('ana'), pendente.id, todayInTz(TZ), 10)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      const aceito = await habits.accept(ctx('ana'), pendente.id, { target: 15 });
      expect(aceito).toMatchObject({ status: 'ACTIVE', target: 15 });
      await habits.log(ctx('ana'), pendente.id, todayInTz(TZ), 15);

      const carla = (await habits.today(ctx('carla'))).pending.find((p) => p.name === 'Alongar')!;
      expect(await habits.decline(ctx('carla'), carla.id)).toEqual({ declined: true });
      expect((await habits.today(ctx('carla'))).pending).toHaveLength(0);
    });

    it('a tabela mostra o estado de cada um e a constância só de quem liberou Hábitos', async () => {
      const antes = await prisma.professionalAccessLog.count({
        where: { professionalId: u.helena!, action: HABIT_CONSISTENCY_ACTION },
      });
      const st = await team.status(u.helena!, g, tplId);
      const por = Object.fromEntries(st.rows.map((r) => [r.name, r]));
      expect(por.ana).toMatchObject({ status: 'ACCEPTED', week: { done: 1, goal: 3 } });
      expect(por.carla).toMatchObject({ status: 'DECLINED', week: null });
      expect(por.diego).toMatchObject({ status: 'NOT_OPENED', week: null });
      // Menos de 5 compartilhando: sem média.
      expect(st.averagePercent).toBeNull();
      // Cada leitura de constância vai para a trilha da pessoa.
      const depois = await prisma.professionalAccessLog.count({
        where: { professionalId: u.helena!, action: HABIT_CONSISTENCY_ACTION },
      });
      expect(depois - antes).toBe(1);
    });

    it('sem Hábitos liberado, a constância some e a recusa fica na trilha', async () => {
      await prisma.professionalLink.updateMany({
        where: { subjectUserId: u.ana!, professionalId: u.helena! },
        data: { scopes: ['WORKOUT'] },
      });
      const st = await team.status(u.helena!, g, tplId);
      const ana = st.rows.find((r) => r.name === 'ana')!;
      expect(ana).toMatchObject({ status: 'ACCEPTED', week: null, notShared: true });
      const negado = await prisma.professionalAccessLog.findFirst({
        where: {
          professionalId: u.helena!,
          subjectUserId: u.ana!,
          action: HABIT_CONSISTENCY_ACTION,
        },
        orderBy: { at: 'desc' },
      });
      expect(negado?.denied).toBe(true);
      await prisma.professionalLink.updateMany({
        where: { subjectUserId: u.ana!, professionalId: u.helena! },
        data: { scopes: ['HABITS'] },
      });
    });
  });

  describe('check-in por QR', () => {
    const t0 = new Date('2026-11-30T21:04:00Z'); // 18:04 em São Paulo

    it('só a recepção (e o dono e o admin) abre o QR', async () => {
      await expect(checkins.qr(u.ana!, g, t0)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(checkins.qr(u.helena!, g, t0)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(checkins.qr(u.fora!, g, t0)).rejects.toBeInstanceOf(NotFoundException);
      const qr = await checkins.qr(u.rita!, g, t0);
      expect(qr.url).toBe(`https://fat.ia.br/checkin/${g}?t=${encodeURIComponent(qr.token)}`);
      expect(qr.ttlSeconds).toBe(30);
    });

    it('a Ana lê o QR: "Visita registrada, Academia Demo · 18:04 · 1ª no mês"; ler de novo não conta em dobro', async () => {
      const { token } = await checkins.qr(u.rita!, g, t0);
      const r = await checkins.checkin(u.ana!, g, token, new Date(t0.getTime() + 3000));
      expect(r).toMatchObject({
        community: { id: g, name: 'Academia Demo' },
        time: '18:04',
        nthInMonth: 1,
        alreadyRegistered: false,
        source: 'QR',
      });
      const de_novo = await checkins.checkin(u.ana!, g, token, new Date(t0.getTime() + 5000));
      expect(de_novo).toMatchObject({ visitId: r.visitId, alreadyRegistered: true, nthInMonth: 1 });
      expect(await prisma.gymVisit.count({ where: { groupId: g, userId: u.ana! } })).toBe(1);
    });

    it('QR vencido, forjado ou de outra comunidade não registra', async () => {
      const { token } = await checkins.qr(u.rita!, g, t0);
      const depois = new Date(t0.getTime() + 60_000);
      await expect(checkins.checkin(u.carla!, g, token, depois)).rejects.toThrow(INVALID_QR);
      // O token desta comunidade, na outra (com a pessoa membro dela).
      await expect(checkins.checkin(u.fora!, g2, token, t0)).rejects.toThrow(INVALID_QR);
      // Um token assinado com outro segredo, com o id certo.
      const forjado = await signCheckinToken('A'.repeat(43), g, t0);
      await expect(checkins.checkin(u.carla!, g, forjado.token, t0)).rejects.toThrow(INVALID_QR);
      expect(await prisma.gymVisit.count({ where: { userId: u.carla! } })).toBe(0);
    });

    it('quem não é membro ativo não registra, nem com QR válido', async () => {
      const { token } = await checkins.qr(u.rita!, g, t0);
      await expect(checkins.checkin(u.fora!, g, token, t0)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await prisma.groupMembership.update({ where: { id: m.eva! }, data: { status: 'LEFT' } });
      await expect(checkins.checkin(u.eva!, g, token, t0)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await prisma.groupMembership.update({ where: { id: m.eva! }, data: { status: 'ACTIVE' } });
    });

    it('o dia é o da comunidade: 23h30 em São Paulo ainda é o mesmo dia', async () => {
      const noite = new Date('2026-11-29T02:30:00Z'); // 28/11 23:30 em São Paulo
      const { token } = await checkins.qr(u.rita!, g, noite);
      await checkins.checkin(u.diego!, g, token, noite);
      const v = await prisma.gymVisit.findFirstOrThrow({ where: { userId: u.diego! } });
      expect(v.localDate).toBe('2026-11-28');
    });

    it('a recepção registra à mão só quem é da comunidade da URL', async () => {
      await expect(checkins.manual(u.rita!, g2, m.carla!, t0)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(checkins.manual(u.ana!, g, m.carla!, t0)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      const r = await checkins.manual(u.rita!, g, m.carla!, t0);
      expect(r).toMatchObject({ source: 'MANUAL', nthInMonth: 1 });
    });

    it('a recepção vê só nome, foto e hora', async () => {
      const view = await checkins.reception(u.rita!, g, new Date(t0.getTime() + 60_000));
      expect(view.today).toBe(2);
      expect(view.presentEstimate).toBe(2);
      expect(view.byHour.find((h) => h.hour === 18)?.count).toBe(2);
      const ana = view.last.find((v) => v.name === 'ana')!;
      expect(Object.keys(ana).sort()).toEqual(
        [
          'at',
          'avatarUrl',
          'membershipId',
          'name',
          'nthInMonth',
          'registeredBy',
          'source',
          'time',
          'visitId',
        ].sort(),
      );
      expect(view.last.find((v) => v.name === 'carla')?.registeredBy).toBe('rita');
    });
  });
});
