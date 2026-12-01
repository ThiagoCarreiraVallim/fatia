import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  communityAgendaAdminApi,
  communityAgendaApi,
  agendaEmptyState,
  agendaHref,
  buildIcs,
  cancelConfirmCopy,
  classScheduleLabel,
  dayStrip,
  deviceTimeHint,
  formatMinute,
  goingLabel,
  modalityTone,
  occurrenceWhenLabel,
  upcomingEventLine,
  icsFileName,
  agendaMonthGrid,
  occurrencesOn,
  parseClockInput,
  registerState,
  teamGoingLabel,
  todayAgendaCopy,
  weekOf,
  type AgendaOccurrence,
  type AgendaOccurrenceDetail,
} from '../community-agenda';
import { activeCommunityTab, AUTO_POST_LABEL, communityTabs } from '../community-feed';
import { activePanelSection, panelHref, panelSections } from '../community-panel';
import { panelNav } from '../panel-shell';
import { configureApiClient } from '../http';

const aula = (over: Partial<AgendaOccurrence> = {}): AgendaOccurrence => ({
  id: 'c.11111111-2222-4333-8444-555555555555.2026-12-02',
  kind: 'class',
  sourceId: '11111111-2222-4333-8444-555555555555',
  title: 'Funcional',
  modality: 'Funcional',
  date: '2026-12-02',
  startMinute: 1140,
  startsAt: '2026-12-02T22:00:00.000Z',
  endsAt: '2026-12-02T23:00:00.000Z',
  durationMin: 60,
  hostName: 'Bruno',
  room: 'Sala 2',
  location: null,
  online: false,
  bookingUrl: null,
  canceled: false,
  canceledReason: null,
  rescheduledTo: null,
  edited: false,
  interested: false,
  going: { count: null, avatars: [] },
  registeredSessionId: null,
  ...over,
});

describe('agenda da comunidade (#397): navegação', () => {
  it('a aba Agenda vem depois do Mural (Cm-03) e some quando a comunidade a esconde', () => {
    expect(communityTabs('g1').map((t) => t.tab)).toEqual([
      'feed',
      'agenda',
      'for-you',
      'challenges',
      'content',
    ]);
    expect(communityTabs('g1').find((t) => t.tab === 'agenda')).toEqual({
      tab: 'agenda',
      label: 'Agenda',
      href: '/community/g1/agenda',
    });
    expect(communityTabs('g1', ['AGENDA']).map((t) => t.tab)).not.toContain('agenda');
    expect(activeCommunityTab('/community/g1/agenda/e.x')).toBe('agenda');
  });

  it('o painel tem Agenda em Comunidade, para quem monta a agenda (não o criador)', () => {
    for (const role of ['OWNER', 'ADMIN', 'PROFESSIONAL', 'RECEPTION'] as const) {
      expect(panelSections(role).map((s) => s.section)).toContain('agenda');
    }
    expect(panelSections('CREATOR').map((s) => s.section)).not.toContain('agenda');
    expect(panelHref('g1', 'agenda')).toBe('/org/g1/agenda');
    expect(activePanelSection('/org/g1/agenda')).toBe('agenda');
    const comunidade = panelNav('OWNER').find((g) => g.key === 'community')!;
    const itens = comunidade.items.map((i) => i.section);
    expect(itens.indexOf('agenda')).toBe(itens.indexOf('challenges') - 1);
  });

  it('o post da agenda no mural tem rótulo', () => {
    expect(AUTO_POST_LABEL.AGENDA.label).toBeTruthy();
  });
});

describe('agenda da comunidade (#397): rotas', () => {
  const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
  afterEach(() => fetchMock.mockClear());

  it('as rotas do membro e da equipe, com a chave da ocorrência na URL', async () => {
    configureApiClient({ resolveUrl: (p) => p, fetch: fetchMock as unknown as typeof fetch });
    await communityAgendaApi.list('g1', { from: '2026-12-01', to: '2026-12-07', modality: 'Yoga' });
    await communityAgendaApi.detail('g1', 'e.abc');
    await communityAgendaApi.setInterest('g1', 'c.abc.2026-12-02');
    await communityAgendaApi.clearInterest('g1', 'c.abc.2026-12-02');
    await communityAgendaApi.registerSession('g1', 'e.abc');
    await communityAgendaApi.today();
    await communityAgendaAdminApi.manage('g1', { from: '2026-12-01', to: '2026-12-31' });
    await communityAgendaAdminApi.cancel('g1', 'e.abc', { reason: 'Chuva' });
    const chamadas = fetchMock.mock.calls.map((c) => {
      const [url, init] = c as unknown as [string, RequestInit | undefined];
      return `${init?.method ?? 'GET'} ${url}`;
    });
    expect(chamadas).toEqual([
      'GET /api/groups/g1/agenda?from=2026-12-01&to=2026-12-07&modality=Yoga',
      'GET /api/groups/g1/agenda/occurrences/e.abc',
      'PUT /api/groups/g1/agenda/c.abc.2026-12-02/interest',
      'DELETE /api/groups/g1/agenda/c.abc.2026-12-02/interest',
      'POST /api/groups/g1/agenda/e.abc/register-session',
      'GET /api/agenda/today',
      'GET /api/groups/g1/agenda/manage?from=2026-12-01&to=2026-12-31',
      'POST /api/groups/g1/agenda/e.abc/cancel',
    ]);
  });
});

describe('agenda da comunidade (#397): textos e regras de tela', () => {
  it('horário: formata e lê o que a pessoa digita', () => {
    expect(formatMinute(1140)).toBe('19:00');
    expect(formatMinute(7 * 60 + 5)).toBe('07:05');
    expect(parseClockInput('19:00')).toBe(1140);
    expect(parseClockInput('7h30')).toBe(450);
    expect(parseClockInput('7h')).toBe(420);
    expect(parseClockInput('25:00')).toBeNull();
    expect(parseClockInput('abc')).toBeNull();
  });

  it('o seletor de dias começa em Hoje', () => {
    const dias = dayStrip('2026-12-02', 3);
    expect(dias.map((d) => d.label)).toEqual(['Hoje', 'qui', 'sex']);
    expect(dias[0]).toMatchObject({ date: '2026-12-02', day: 2, isToday: true });
  });

  it('os vazios: sem agenda, dia sem aula e filtro sem resultado', () => {
    expect(agendaEmptyState({ hasAgenda: false }, 0, 0, '2026-12-06', null)?.title).toBe(
      'A academia ainda não publicou a agenda',
    );
    expect(agendaEmptyState({ hasAgenda: true }, 0, 0, '2026-12-06', null)?.title).toBe(
      'Sem aulas no domingo',
    );
    expect(agendaEmptyState({ hasAgenda: true }, 0, 0, '2026-12-02', null)?.title).toBe(
      'Sem aulas na quarta',
    );
    expect(agendaEmptyState({ hasAgenda: true }, 2, 0, '2026-12-02', 'Yoga')).toEqual({
      title: 'Nada de Yoga neste dia',
      description: 'Tente outro dia ou “Todas”.',
    });
    expect(agendaEmptyState({ hasAgenda: true }, 2, 2, '2026-12-02', null)).toBeNull();
  });

  it('o filtro por modalidade ignora maiúsculas, e "Eventos" mostra só os eventos', () => {
    const lista = [aula(), aula({ id: 'y', modality: 'Yoga' }), aula({ id: 'e', kind: 'event' })];
    expect(occurrencesOn(lista, '2026-12-02', 'yoga').map((o) => o.id)).toEqual(['y']);
    expect(occurrencesOn(lista, '2026-12-02', 'Eventos').map((o) => o.id)).toEqual(['e']);
    expect(modalityTone(['Funcional', 'Yoga'], 'yoga')).toBe('water');
    expect(occurrenceWhenLabel({ date: '2026-11-14', startMinute: 540, durationMin: 60 })).toBe(
      'sáb, 14 nov · 9h – 10h',
    );
    expect(
      upcomingEventLine({
        date: '2026-11-15',
        startMinute: 540,
        room: 'Sala 2',
        location: null,
        online: false,
      }),
    ).toBe('15 nov · 9h · Sala 2');
    expect(occurrencesOn(lista, '2026-12-02', null)).toHaveLength(3);
  });

  it('"N vão": abaixo de 5 só o convite; a equipe vê "menos de 5"', () => {
    expect(goingLabel({ count: null, avatars: [] }, false)).toBe('Seja um dos primeiros');
    expect(goingLabel({ count: null, avatars: [] }, true)).toBe('Você vai');
    expect(goingLabel({ count: 12, avatars: [] }, true)).toBe('12 vão');
    expect(teamGoingLabel(null)).toBe('menos de 5');
    expect(teamGoingLabel(7)).toBe('7 vão');
    expect(cancelConfirmCopy(null, 'class')).toBe(
      'Avisamos por push quem marcou Vou nesta aula (menos de 5 pessoas).',
    );
    expect(cancelConfirmCopy(9, 'event')).toBe(
      'Avisamos por push as 9 pessoas que marcaram Vou neste evento.',
    );
  });

  it('a segunda linha no fuso do aparelho só quando difere', () => {
    const s = '2026-12-02T22:00:00.000Z';
    expect(deviceTimeHint(s, 'America/Sao_Paulo', 'America/Sao_Paulo')).toBeNull();
    expect(deviceTimeHint(s, 'America/Sao_Paulo', 'Europe/Lisbon')).toBe('22:00 no seu horário');
  });

  it('"Registrar a aula" só depois do fim, e uma vez', () => {
    const o = aula();
    expect(registerState(o, new Date('2026-12-02T22:30:00Z'))).toBe('before');
    expect(registerState(o, new Date('2026-12-02T23:00:00Z'))).toBe('can_register');
    expect(registerState({ ...o, registeredSessionId: 's1' })).toBe('registered');
    expect(registerState({ ...o, canceled: true })).toBe('canceled');
  });

  it('o cartão do Hoje (Al-H1b)', () => {
    const item = {
      groupId: 'g1',
      groupName: 'Academia',
      timezone: 'America/Sao_Paulo',
      occurrence: aula(),
    };
    expect(todayAgendaCopy({ ...item, state: 'soon' })).toMatchObject({
      title: 'Funcional · 19h',
      line: 'Academia · você marcou Vou',
    });
    expect(todayAgendaCopy({ ...item, state: 'to_register' })).toMatchObject({
      eyebrow: 'Você marcou Vou. Foi?',
      line: 'Registrar a aula · 60 min',
      action: 'register',
    });
    expect(todayAgendaCopy({ ...item, state: 'registered' }).line).toBe('Aula registrada · 60 min');
  });

  it('o .ics tem o horário em UTC, o local e escapa vírgula e ponto e vírgula', () => {
    const det: AgendaOccurrenceDetail = {
      ...aula({ kind: 'event', id: 'e.x', location: 'Parque, portão 3; entrada' }),
      groupId: 'g1',
      groupName: 'Academia',
      timezone: 'America/Sao_Paulo',
      description: 'Traga água',
      onlineUrl: null,
      coverUrl: null,
      preferences: { showPhoto: false, remind1h: true, sheetSeen: true },
    };
    const ics = buildIcs(
      det,
      'https://fat.ia.br/community/g1/agenda/e.x',
      new Date('2026-12-01T00:00:00Z'),
    );
    expect(ics).toContain('DTSTART:20261202T220000Z');
    expect(ics).toContain('DTEND:20261202T230000Z');
    expect(ics).toContain('LOCATION:Parque\\, portão 3\\; entrada');
    expect(ics).toContain('UID:e.x@fat.ia.br');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(icsFileName({ title: 'Aulão de sábado!', date: '2026-12-05' })).toBe(
      'aulao-de-sabado-2026-12-05.ics',
    );
  });

  it('calendário do painel: mês de segunda a domingo e a semana', () => {
    const dez = agendaMonthGrid('2026-12');
    expect(dez[0]![0]).toBe('2026-11-30');
    expect(dez.at(-1)!.at(-1)).toBe('2027-01-03');
    expect(weekOf('2026-12-02')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(classScheduleLabel({ weekdays: [1, 3, 5], startMinute: 1140 })).toBe(
      'seg, qua e sex · 19:00',
    );
  });

  it('o caminho da ocorrência é o mesmo do aviso', () => {
    expect(agendaHref('g1', 'c.a.2026-12-02')).toBe('/community/g1/agenda/c.a.2026-12-02');
  });
});
