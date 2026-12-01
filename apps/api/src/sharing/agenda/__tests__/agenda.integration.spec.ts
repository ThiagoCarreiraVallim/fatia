import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma.service';
import type { Notice, NotificationService } from '../../../notifications/notification.service';
import type { MediaService } from '../../../storage/media.service';
import { CommunityAgendaService } from '../agenda.service';
import { AgendaAdminService } from '../agenda-admin.service';
import { AgendaReminderJob } from '../agenda-reminder.job';

/**
 * A agenda da comunidade (#397, ADR 042): a equipe monta aulas fixas e
 * eventos, o membro vê no fuso da comunidade, marca "Vou", recebe o lembrete e
 * registra a aula. "N vão" só com 5 ou mais; a equipe vê só a contagem.
 */
describe('agenda da comunidade (integração)', () => {
  const prisma = new PrismaService();
  const enviados: { userIds: string[]; notice: Notice }[] = [];
  const notifications = {
    notify: (userIds: readonly string[], notice: Notice) =>
      void enviados.push({ userIds: [...userIds], notice }),
    notifyGrouped: () => undefined,
    drain: async () => undefined,
  } as unknown as NotificationService;
  const media = {
    viewOrNull: async (f: { id: string } | null) =>
      f ? { id: f.id, url: `https://cdn/${f.id}` } : null,
    resolveForGroup: async () => {
      throw new NotFoundException('File not found');
    },
  } as unknown as MediaService;

  // Quarta, 2 de dezembro de 2026, 12:00 em São Paulo (15:00 UTC).
  let agora = new Date('2026-12-02T15:00:00Z');
  const clock = () => agora;
  const agenda = new CommunityAgendaService(prisma, media);
  const admin = new AgendaAdminService(prisma, notifications, media);
  const job = new AgendaReminderJob(prisma, notifications);
  agenda.clock = clock;
  admin.clock = clock;

  const stamp = `t397-${Date.now()}`;
  const criados: string[] = [];
  const grupos: string[] = [];
  let n = 0;

  async function pessoa(nome: string) {
    n += 1;
    const user = await prisma.user.create({
      data: { logtoSub: `${stamp}-${n}`, email: `${stamp}-${n}@test.local`, name: nome },
    });
    criados.push(user.id);
    return user.id;
  }

  async function comunidade(opts: { timezone?: string; isDemo?: boolean } = {}) {
    const dono = await pessoa('Dona Ana');
    const g = await prisma.group.create({
      data: {
        type: 'SPONSORED',
        name: `Academia ${stamp} ${n}`,
        slug: `${stamp}-${n}`,
        ownerId: dono,
        timezone: opts.timezone ?? 'America/Sao_Paulo',
        ...(opts.isDemo ? { isDemo: true, demoOwnerId: dono } : {}),
      },
    });
    grupos.push(g.id);
    await prisma.groupMembership.create({
      data: { groupId: g.id, userId: dono, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
    });
    const add = async (
      nome: string,
      role: 'MEMBER' | 'PROFESSIONAL' | 'RECEPTION' | 'CREATOR' = 'MEMBER',
      extra: { agendaShowPhoto?: boolean; status?: 'ACTIVE' | 'LEFT' } = {},
    ) => {
      const id = await pessoa(nome);
      await prisma.groupMembership.create({
        data: {
          groupId: g.id,
          userId: id,
          role,
          status: extra.status ?? 'ACTIVE',
          joinedAt: new Date(),
          agendaShowPhoto: extra.agendaShowPhoto ?? false,
        },
      });
      return id;
    };
    return { dono, groupId: g.id, add };
  }

  const funcional = {
    title: 'Funcional',
    modality: 'Funcional',
    weekdays: [1, 3, 5],
    startMinute: 19 * 60,
    durationMin: 60,
    hostName: 'Bruno',
    room: 'Sala 2',
    activeFrom: '2026-11-30',
  };

  beforeEach(() => {
    enviados.length = 0;
    agora = new Date('2026-12-02T15:00:00Z');
  });

  afterAll(async () => {
    await prisma.workoutSession.deleteMany({ where: { userId: { in: criados } } });
    await prisma.group.deleteMany({ where: { id: { in: grupos } } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  it('rascunho é só da equipe; publicada, a aula aparece no fuso da comunidade', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: false });
    expect(aula.status).toBe('DRAFT');

    const vazio = await agenda.list(ana, groupId, { from: '2026-11-30', to: '2026-12-06' });
    expect(vazio.hasAgenda).toBe(false);
    expect(vazio.occurrences).toEqual([]);

    await admin.updateClass(dono, groupId, aula.id, { publish: true });
    const semana = await agenda.list(ana, groupId, { from: '2026-11-30', to: '2026-12-06' });
    expect(semana.hasAgenda).toBe(true);
    expect(semana.timezone).toBe('America/Sao_Paulo');
    expect(semana.occurrences.map((o) => o.date)).toEqual([
      '2026-11-30',
      '2026-12-02',
      '2026-12-04',
    ]);
    const qua = semana.occurrences[1]!;
    expect(qua).toMatchObject({
      id: `c.${aula.id}.2026-12-02`,
      kind: 'class',
      title: 'Funcional',
      startMinute: 1140,
      startsAt: '2026-12-02T22:00:00.000Z',
      endsAt: '2026-12-02T23:00:00.000Z',
      hostName: 'Bruno',
      room: 'Sala 2',
      canceled: false,
      interested: false,
      going: { count: null, avatars: [] },
    });
    expect(semana.modalities).toEqual(['Funcional']);
  });

  it('o fuso é o da comunidade, não o do servidor', async () => {
    const { dono, groupId, add } = await comunidade({ timezone: 'Europe/Lisbon' });
    const ana = await add('Ana');
    await admin.createClass(dono, groupId, { ...funcional, weekdays: [3], publish: true });
    const [qua] = (await agenda.list(ana, groupId, { from: '2026-12-02', to: '2026-12-02' }))
      .occurrences;
    expect(qua!.startsAt).toBe('2026-12-02T19:00:00.000Z');
  });

  it('filtro por modalidade e o período recusado', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    await admin.createClass(dono, groupId, { ...funcional, publish: true });
    await admin.createClass(dono, groupId, {
      ...funcional,
      title: 'Yoga',
      modality: 'Yoga',
      weekdays: [2],
      startMinute: 7 * 60,
      publish: true,
    });
    const yoga = await agenda.list(ana, groupId, {
      from: '2026-11-30',
      to: '2026-12-06',
      modality: 'yoga',
    });
    expect(yoga.occurrences.map((o) => o.title)).toEqual(['Yoga']);
    expect(yoga.modalities).toEqual(['Funcional', 'Yoga']);
    await expect(
      agenda.list(ana, groupId, { from: '2026-12-06', to: '2026-11-30' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      agenda.list(ana, groupId, { from: '2026-01-01', to: '2026-12-31' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('só a equipe que monta a agenda cria; criador e membro não; quem é de fora nem vê', async () => {
    const { groupId, add } = await comunidade();
    const recepcao = await add('Rita', 'RECEPTION');
    const criador = await add('Caio', 'CREATOR');
    const ana = await add('Ana');
    const fora = await pessoa('Fora');
    await expect(
      admin.createClass(recepcao, groupId, { ...funcional, publish: true }),
    ).resolves.toMatchObject({
      status: 'PUBLISHED',
    });
    await expect(admin.createClass(criador, groupId, funcional)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(admin.createClass(ana, groupId, funcional)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(agenda.list(fora, groupId, {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(admin.manage(ana, groupId, {})).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('"Vou" liga e desliga em 1 toque; a folha "Você vai!" abre só na primeira vez', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;

    const primeiro = await agenda.setInterest(ana, groupId, key);
    expect(primeiro).toMatchObject({ interested: true, showSheet: true });
    expect(primeiro.preferences).toEqual({ showPhoto: false, remind1h: true, sheetSeen: true });
    // Repetir não duplica.
    await agenda.setInterest(ana, groupId, key);
    expect(await prisma.agendaInterest.count({ where: { occurrenceKey: key } })).toBe(1);

    const outro = await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-04`);
    expect(outro.showSheet).toBe(false);

    expect((await agenda.detail(ana, groupId, key)).interested).toBe(true);
    await agenda.clearInterest(ana, groupId, key);
    expect((await agenda.detail(ana, groupId, key)).interested).toBe(false);
    await expect(agenda.clearInterest(ana, groupId, key)).resolves.toMatchObject({
      interested: false,
    });
  });

  it('"Vou" não atravessa comunidades: a aula de A pela URL de B é 404', async () => {
    const a = await comunidade();
    const b = await comunidade();
    const ana = await b.add('Ana');
    const aula = await admin.createClass(a.dono, a.groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    await expect(agenda.setInterest(ana, b.groupId, key)).rejects.toBeInstanceOf(NotFoundException);
    await expect(agenda.setInterest(ana, a.groupId, key)).rejects.toBeInstanceOf(NotFoundException);
    await expect(agenda.detail(ana, b.groupId, key)).rejects.toBeInstanceOf(NotFoundException);
    // Dia em que a aula não acontece (terça) e rascunho também são 404.
    await expect(
      agenda.setInterest(a.dono, a.groupId, `c.${aula.id}.2026-12-01`),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(agenda.setInterest(ana, b.groupId, 'manage')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('"N vão": nada abaixo de 5; com 5, o número e as fotos só de quem ligou', async () => {
    const { dono, groupId, add } = await comunidade();
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    const gente = [
      await add('Bia', 'MEMBER', { agendaShowPhoto: true }),
      await add('Caio'),
      await add('Duda'),
      await add('Edu'),
    ];
    for (const id of gente) await agenda.setInterest(id, groupId, key);
    expect((await agenda.detail(dono, groupId, key)).going).toEqual({ count: null, avatars: [] });
    const manage4 = await admin.manage(dono, groupId, { from: '2026-12-02', to: '2026-12-02' });
    expect(manage4.occurrences.find((o) => o.id === key)!.going).toBeNull();

    const fabi = await add('Fabi Lima');
    await agenda.setInterest(fabi, groupId, key);
    // A equipe (a dona) vê só o número; o membro vê as iniciais de quem ligou a foto.
    const cinco = await agenda.detail(dono, groupId, key);
    expect(cinco.going).toEqual({ count: 5, avatars: [] });
    const visto = await agenda.detail(fabi, groupId, key);
    expect(visto.going.count).toBe(5);
    expect(visto.going.avatars).toEqual([{ initials: 'B', avatarUrl: null }]);
    expect(JSON.stringify(visto.going)).not.toContain('Bia');
    const manage5 = await admin.manage(dono, groupId, { from: '2026-12-02', to: '2026-12-02' });
    expect(manage5.occurrences.find((o) => o.id === key)!.going).toBe(5);
    // A visão da equipe nunca traz nomes.
    expect(JSON.stringify(manage5)).not.toContain('Bia');
  });

  it('quem saiu da comunidade não conta nem marca', async () => {
    const { dono, groupId, add } = await comunidade();
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const saiu = await add('Saiu', 'MEMBER', { status: 'LEFT' });
    await expect(
      agenda.setInterest(saiu, groupId, `c.${aula.id}.2026-12-02`),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cancelar só hoje: risca com motivo, desliga "Vou" e avisa quem marcou uma vez só', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const bia = await add('Bia');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    await agenda.setInterest(ana, groupId, key);

    const r = await admin.cancelOccurrence(dono, groupId, key, { reason: 'Professor doente' });
    expect(r.notified).toBeNull();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.userIds).toEqual([ana]);
    expect(enviados[0]!.notice).toMatchObject({ kind: 'SCHEDULE' });
    expect(enviados[0]!.notice.url).toBe(`/community/${groupId}/agenda/${key}`);
    expect(enviados[0]!.notice.title).toContain('Funcional');

    // De novo: não manda outro aviso.
    await admin.cancelOccurrence(dono, groupId, key, { reason: 'Professor doente' });
    expect(enviados).toHaveLength(1);

    const qua = await agenda.detail(bia, groupId, key);
    expect(qua).toMatchObject({ canceled: true, canceledReason: 'Professor doente' });
    await expect(agenda.setInterest(bia, groupId, key)).rejects.toBeInstanceOf(ConflictException);
    // A sexta segue de pé.
    expect((await agenda.detail(bia, groupId, `c.${aula.id}.2026-12-04`)).canceled).toBe(false);

    await admin.restoreOccurrence(dono, groupId, key);
    expect((await agenda.detail(bia, groupId, key)).canceled).toBe(false);
  });

  it('a comunidade de demonstração não manda push de cancelamento nem lembrete', async () => {
    const { dono, groupId, add } = await comunidade({ isDemo: true });
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-02`);
    await admin.cancelOccurrence(dono, groupId, `c.${aula.id}.2026-12-02`, { reason: 'Teste' });
    await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-04`);
    await job.run(new Date('2026-12-04T21:30:00Z'));
    // O job é global: outras comunidades do banco podem lembrar; esta, não.
    expect(enviados.filter((e) => e.userIds.includes(ana))).toEqual([]);
  });

  it('editar esta muda só o dia e avisa a mudança de horário; editar todas muda a grade', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-04`;
    await agenda.setInterest(ana, groupId, key);
    await admin.editOccurrence(dono, groupId, key, { startMinute: 18 * 60, hostName: 'Helena' });
    const sex = await agenda.detail(ana, groupId, key);
    expect(sex).toMatchObject({ startMinute: 1080, hostName: 'Helena', edited: true });
    expect(enviados.map((e) => e.notice.kind)).toEqual(['SCHEDULE']);
    expect(enviados[0]!.userIds).toEqual([ana]);

    await admin.updateClass(dono, groupId, aula.id, { room: 'Sala 3' });
    expect((await agenda.detail(ana, groupId, `c.${aula.id}.2026-12-07`)).room).toBe('Sala 3');
  });

  it('cancelar todas tira a aula da grade e avisa quem marcou nas próximas', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-04`);
    await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-07`);
    await admin.cancelOccurrence(dono, groupId, `c.${aula.id}.2026-12-04`, {
      reason: 'Saiu da grade',
      scope: 'all',
    });
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.userIds).toEqual([ana]);
    const semana = await agenda.list(ana, groupId, { from: '2026-12-04', to: '2026-12-07' });
    expect(semana.occurrences.every((o) => o.canceled)).toBe(true);
  });

  it('evento: online com link, "Reservar" só https, cancelado com nova data, e nos próximos eventos', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    await expect(
      admin.createEvent(dono, groupId, {
        title: 'Aulão',
        date: '2026-12-05',
        startMinute: 9 * 60,
        durationMin: 90,
        bookingUrl: 'http://inseguro.example',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    const ev = await admin.createEvent(dono, groupId, {
      title: 'Aulão de sábado',
      modality: 'Aulão',
      date: '2026-12-05',
      startMinute: 9 * 60,
      durationMin: 90,
      location: 'Parque Ibirapuera, portão 3',
      hostName: 'Bruno',
      description: 'Traga água.',
      bookingUrl: 'https://app.academia.example/reservar',
      publish: true,
    });
    const online = await admin.createEvent(dono, groupId, {
      title: 'Live de mobilidade',
      date: '2026-12-09',
      startMinute: 20 * 60,
      durationMin: 30,
      online: true,
      onlineUrl: 'https://meet.example/abc',
      publish: true,
    });
    const lista = await agenda.list(ana, groupId, { from: '2026-12-02', to: '2026-12-06' });
    expect(lista.occurrences.map((o) => o.title)).toEqual(['Aulão de sábado']);
    expect(lista.upcomingEvents.map((o) => o.title)).toEqual([
      'Aulão de sábado',
      'Live de mobilidade',
    ]);
    const det = await agenda.detail(ana, groupId, `e.${ev.id}`);
    expect(det).toMatchObject({
      kind: 'event',
      startsAt: '2026-12-05T12:00:00.000Z',
      location: 'Parque Ibirapuera, portão 3',
      bookingUrl: 'https://app.academia.example/reservar',
      description: 'Traga água.',
      online: false,
    });
    expect((await agenda.detail(ana, groupId, `e.${online.id}`)).onlineUrl).toBe(
      'https://meet.example/abc',
    );

    await admin.cancelOccurrence(dono, groupId, `e.${ev.id}`, {
      reason: 'Chuva',
      rescheduledTo: { date: '2026-12-12', startMinute: 9 * 60 },
    });
    expect(await agenda.detail(ana, groupId, `e.${ev.id}`)).toMatchObject({
      canceled: true,
      canceledReason: 'Chuva',
      rescheduledTo: '2026-12-12T12:00:00.000Z',
    });
  });

  it('"Registrar a aula" só depois do fim, uma vez por ocorrência, como treino da pessoa', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const bia = await add('Bia');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    await agenda.setInterest(ana, groupId, key);
    await expect(agenda.registerSession(ana, groupId, key)).rejects.toBeInstanceOf(
      ConflictException,
    );

    agora = new Date('2026-12-02T23:30:00Z');
    const r = await agenda.registerSession(ana, groupId, key);
    expect(r).toMatchObject({ alreadyRegistered: false, title: 'Funcional', durationMin: 60 });
    const s = await prisma.workoutSession.findUniqueOrThrow({ where: { id: r.sessionId } });
    expect(s).toMatchObject({
      userId: ana,
      planName: 'Funcional',
      groupClass: true,
      agendaRef: key,
      startedAt: new Date('2026-12-02T22:00:00Z'),
      completedAt: new Date('2026-12-02T23:00:00Z'),
    });
    const de_novo = await agenda.registerSession(ana, groupId, key);
    expect(de_novo).toMatchObject({ sessionId: r.sessionId, alreadyRegistered: true });
    expect((await agenda.detail(ana, groupId, key)).registeredSessionId).toBe(r.sessionId);
    // Autodeclaração: quem não marcou "Vou" também registra o próprio treino.
    await expect(agenda.registerSession(bia, groupId, key)).resolves.toMatchObject({
      alreadyRegistered: false,
    });
    // O de Ana não aparece para Bia.
    expect((await agenda.detail(bia, groupId, key)).registeredSessionId).not.toBe(r.sessionId);
  });

  it('o Hoje mostra a aula com "Vou": antes, depois para registrar, e registrada', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    expect(await agenda.today(ana)).toEqual([]);
    await agenda.setInterest(ana, groupId, key);
    expect((await agenda.today(ana)).map((i) => i.state)).toEqual(['soon']);
    agora = new Date('2026-12-02T23:10:00Z');
    expect((await agenda.today(ana)).map((i) => i.state)).toEqual(['to_register']);
    await agenda.registerSession(ana, groupId, key);
    expect((await agenda.today(ana)).map((i) => i.state)).toEqual(['registered']);
  });

  it('lembrete 1 h antes: uma vez, só para quem pediu', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const bia = await add('Bia');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    await agenda.setInterest(ana, groupId, key);
    await agenda.setInterest(bia, groupId, key);
    await agenda.setPreferences(bia, groupId, { remind1h: false });

    // O job é global (outras comunidades do banco também lembram): conta só as daqui.
    const daqui = () =>
      enviados.filter(
        (e) => e.notice.kind === 'SCHEDULE_REMINDER' && e.notice.url.includes(groupId),
      );
    // 17:50 em São Paulo ainda é cedo; 18:05 já está dentro da hora.
    await job.run(new Date('2026-12-02T20:50:00Z'));
    expect(daqui()).toHaveLength(0);
    await job.run(new Date('2026-12-02T21:05:00Z'));
    await job.run(new Date('2026-12-02T21:06:00Z'));
    expect(daqui()).toHaveLength(1);
    expect(daqui()[0]!.userIds).toEqual([ana]);
    expect(daqui()[0]!.notice.url).toBe(`/community/${groupId}/agenda/${key}`);
    expect(daqui()[0]!.notice.title).toBe('Funcional hoje às 19:00');
  });

  it('quem marca "Vou" já dentro da hora não recebe lembrete atrasado', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    agora = new Date('2026-12-02T21:40:00Z');
    await agenda.setInterest(ana, groupId, `c.${aula.id}.2026-12-02`);
    await job.run(new Date('2026-12-02T21:41:00Z'));
    expect(enviados.filter((e) => e.userIds.includes(ana))).toEqual([]);
  });

  it('"Publicar no mural também" cria um post da agenda, uma vez', async () => {
    const { dono, groupId } = await comunidade();
    const ev = await admin.createEvent(dono, groupId, {
      title: 'Aulão de sábado',
      date: '2026-12-05',
      startMinute: 9 * 60,
      durationMin: 60,
      publish: true,
      postToFeed: true,
    });
    const posts = await prisma.groupPost.findMany({ where: { groupId, autoKind: 'AGENDA' } });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ autoRefId: `e.${ev.id}`, title: 'Aulão de sábado' });
    await admin.updateEvent(dono, groupId, ev.id, { postToFeed: true, description: 'Novo texto' });
    expect(await prisma.groupPost.count({ where: { groupId, autoKind: 'AGENDA' } })).toBe(1);
  });

  it('duplicar cria rascunho; apagar só rascunho', async () => {
    const { dono, groupId } = await comunidade();
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const copia = await admin.duplicateClass(dono, groupId, aula.id);
    expect(copia).toMatchObject({ status: 'DRAFT', title: 'Funcional (cópia)' });
    await expect(admin.deleteClass(dono, groupId, aula.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await admin.deleteClass(dono, groupId, copia.id);
    expect(await prisma.groupClass.count({ where: { id: copia.id } })).toBe(0);
  });

  it('apagar a conta apaga os "Vou" da pessoa; o dos outros fica', async () => {
    const { dono, groupId, add } = await comunidade();
    const ana = await add('Ana');
    const bia = await add('Bia');
    const aula = await admin.createClass(dono, groupId, { ...funcional, publish: true });
    const key = `c.${aula.id}.2026-12-02`;
    await agenda.setInterest(ana, groupId, key);
    await agenda.setInterest(bia, groupId, key);
    await prisma.user.delete({ where: { id: ana } });
    expect(await prisma.agendaInterest.count({ where: { occurrenceKey: key } })).toBe(1);
  });

  it('a aula de outra comunidade não se edita pela URL desta', async () => {
    const a = await comunidade();
    const b = await comunidade();
    const aula = await admin.createClass(a.dono, a.groupId, { ...funcional, publish: true });
    await expect(
      admin.updateClass(b.dono, b.groupId, aula.id, { title: 'X' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      admin.cancelOccurrence(b.dono, b.groupId, `c.${aula.id}.2026-12-02`, { reason: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
