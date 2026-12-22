import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AgendaOccurrence,
  AgendaOccurrenceDetail,
  AgendaView,
  MyGroup,
} from '@fatia/api-client';

const params = vi.hoisted(() => ({ value: { groupId: 'g1' } as Record<string, string> }));
vi.mock('next/navigation', async () => ({
  ...(await import('../../__tests__/search-params')),
  useParams: () => params.value,
  usePathname: () => '/community/g1/agenda',
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    groupsApi: { get: vi.fn() },
    forYouApi: { get: vi.fn() },
    communityAgendaApi: {
      list: vi.fn(),
      detail: vi.fn(),
      setInterest: vi.fn(),
      clearInterest: vi.fn(),
      registerSession: vi.fn(),
      setPreferences: vi.fn(),
      preferences: vi.fn(),
    },
  };
});

import { communityAgendaApi, forYouApi, groupsApi } from '@fatia/api-client';
import CommunityAgendaPage from '../page';
import AgendaOccurrencePage from '../[occurrenceId]/page';

const PREFS = { showPhoto: false, remind1h: true, sheetSeen: false };

const aula = (over: Partial<AgendaOccurrence> = {}): AgendaOccurrence => ({
  id: 'c.cl1.2026-12-02',
  kind: 'class',
  sourceId: 'cl1',
  title: 'Funcional',
  modality: 'Funcional',
  date: '2026-12-02',
  startMinute: 1140,
  startsAt: '2099-12-02T22:00:00.000Z',
  endsAt: '2099-12-02T23:00:00.000Z',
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

const view = (over: Partial<AgendaView> = {}): AgendaView => ({
  groupId: 'g1',
  timezone: 'America/Sao_Paulo',
  from: '2026-12-02',
  to: '2026-12-08',
  hasAgenda: true,
  modalities: ['Funcional', 'Yoga'],
  occurrences: [aula()],
  upcomingEvents: [],
  preferences: PREFS,
  ...over,
});

function wrap(ui: React.ReactNode) {
  vi.mocked(groupsApi.get).mockResolvedValue({ id: 'g1', name: 'Academia' } as MyGroup);
  vi.mocked(forYouApi.get).mockResolvedValue({ count: 0 } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('/community/[groupId]/agenda (Cm-23, #397)', () => {
  afterEach(() => {
    history.replaceState(null, '', '/');
    vi.clearAllMocks();
    params.value = { groupId: 'g1' };
  });

  it('mantém data e modalidade ao reabrir a entrada da agenda no histórico', async () => {
    vi.mocked(communityAgendaApi.list).mockResolvedValue(view());
    const { unmount } = wrap(<CommunityAgendaPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Yoga' }));
    await userEvent.click(screen.getByRole('tab', { name: /domingo/ }));
    unmount();
    wrap(<CommunityAgendaPage />);
    expect(await screen.findByRole('tab', { name: /domingo/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Yoga' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('a aula do dia com hora, duração, professor e sala, e "Vou" em 1 toque com a folha na primeira vez', async () => {
    vi.mocked(communityAgendaApi.list).mockResolvedValue(view());
    vi.mocked(communityAgendaApi.setInterest).mockResolvedValue({
      interested: true,
      showSheet: true,
      going: { count: null, avatars: [] },
      preferences: { ...PREFS, sheetSeen: true },
    });
    wrap(<CommunityAgendaPage />);
    const item = (await screen.findByText('Funcional', { selector: 'span' })).closest('li')!;
    expect(within(item).getByText('19:00')).toBeInTheDocument();
    expect(within(item).getByText('60 min')).toBeInTheDocument();
    expect(within(item).getByText('Bruno · Sala 2')).toBeInTheDocument();
    await userEvent.click(within(item).getByRole('button', { name: 'Vou em Funcional' }));
    expect(communityAgendaApi.setInterest).toHaveBeenCalledWith('g1', 'c.cl1.2026-12-02');
    expect(await screen.findByText('Você vai!')).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'Mostrar minha foto para quem vai' }),
    ).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('switch', { name: 'Lembrar 1 h antes' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.queryByText(/vaga(s)? dispon|lista de espera|presença/i)).toBeNull();
  });

  it('cancelada aparece riscada com o motivo e sem "Vou"', async () => {
    vi.mocked(communityAgendaApi.list).mockResolvedValue(
      view({ occurrences: [aula({ canceled: true, canceledReason: 'Feriado' })] }),
    );
    wrap(<CommunityAgendaPage />);
    expect(await screen.findByText('Cancelada · Feriado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vou em/ })).toBeNull();
  });

  it('os vazios: sem agenda (Cm-23b), dia sem aula (Cm-23c) e filtro sem resultado (Cm-23d)', async () => {
    vi.mocked(communityAgendaApi.list).mockResolvedValueOnce(
      view({ hasAgenda: false, occurrences: [], modalities: [] }),
    );
    const { unmount } = wrap(<CommunityAgendaPage />);
    expect(await screen.findByText('A academia ainda não publicou a agenda')).toBeInTheDocument();
    unmount();

    vi.mocked(communityAgendaApi.list).mockResolvedValue(view());
    wrap(<CommunityAgendaPage />);
    await screen.findByText('19:00');
    await userEvent.click(screen.getByRole('button', { name: 'Yoga' }));
    expect(screen.getByText('Nada de Yoga neste dia')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Todas' }));
    // Domingo, 6 de dezembro: sem aula.
    await userEvent.click(screen.getByRole('tab', { name: /domingo/ }));
    expect(screen.getByText('Sem aulas no domingo')).toBeInTheDocument();
  });
});

describe('/community/[groupId]/agenda/[occurrenceId] (Cm-24, #397)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    params.value = { groupId: 'g1' };
  });

  const detalhe = (over: Partial<AgendaOccurrenceDetail> = {}): AgendaOccurrenceDetail => ({
    ...aula({
      id: 'e.ev1',
      kind: 'event',
      sourceId: 'ev1',
      title: 'Aulão de sábado',
      modality: 'Aulão',
      room: null,
      location: 'Parque Ibirapuera',
      date: '2026-12-05',
      startMinute: 540,
    }),
    groupId: 'g1',
    groupName: 'Academia',
    timezone: 'America/Sao_Paulo',
    description: 'Traga água.',
    onlineUrl: null,
    coverUrl: null,
    preferences: { ...PREFS, sheetSeen: true },
    ...over,
  });

  it('local com mapa, aviso de interesse, "N vão" só com 5+ e reserva só com link', async () => {
    params.value = { groupId: 'g1', occurrenceId: 'e.ev1' };
    vi.mocked(communityAgendaApi.detail).mockResolvedValue(
      detalhe({
        going: { count: 7, avatars: [{ initials: 'B', avatarUrl: null }] },
        bookingUrl: 'https://app.academia.example/reservar',
      }),
    );
    wrap(<AgendaOccurrencePage />);
    expect(await screen.findByText(/Parque Ibirapuera · Academia/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver Parque Ibirapuera no mapa' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByText('7 vão')).toBeInTheDocument();
    expect(screen.getByText('Vou é só interesse. Não reserva vaga.')).toBeInTheDocument();
    const reserva = screen.getByRole('link', { name: /Reservar no app da academia/ });
    expect(reserva).toHaveAttribute('href', 'https://app.academia.example/reservar');
    expect(reserva).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByRole('button', { name: /Adicionar ao calendário/ })).toBeInTheDocument();
  });

  it('online com menos de 5: só "Seja um dos primeiros", sem número nem fotos, nem reserva', async () => {
    params.value = { groupId: 'g1', occurrenceId: 'e.ev1' };
    vi.mocked(communityAgendaApi.detail).mockResolvedValue(
      detalhe({ online: true, location: null, onlineUrl: 'https://meet.example/x' }),
    );
    wrap(<AgendaOccurrencePage />);
    expect(await screen.findByText('Seja um dos primeiros')).toBeInTheDocument();
    expect(screen.queryByText(/\d+ vão/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Reservar/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Entrar no evento online' })).toBeInTheDocument();
  });

  it('cancelado: motivo, nova data e sem "Vou"', async () => {
    params.value = { groupId: 'g1', occurrenceId: 'e.ev1' };
    vi.mocked(communityAgendaApi.detail).mockResolvedValue(
      detalhe({
        canceled: true,
        canceledReason: 'Chuva',
        rescheduledTo: '2026-12-12T12:00:00.000Z',
      }),
    );
    wrap(<AgendaOccurrencePage />);
    expect(await screen.findByText('Cancelado')).toBeInTheDocument();
    expect(screen.getByText('Chuva. Remarcado para sáb, 12 dez')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Vou/ })).toBeNull();
  });

  it('depois do fim: "Registrar a aula" em 1 toque e depois "Aula registrada" com "Ver"', async () => {
    params.value = { groupId: 'g1', occurrenceId: 'c.cl1.2026-12-02' };
    vi.mocked(communityAgendaApi.detail).mockResolvedValue({
      ...detalhe(),
      ...aula({
        interested: true,
        startsAt: '2020-12-02T22:00:00.000Z',
        endsAt: '2020-12-02T23:00:00.000Z',
      }),
    });
    vi.mocked(communityAgendaApi.registerSession).mockResolvedValue({
      sessionId: 's1',
      alreadyRegistered: false,
      title: 'Funcional',
      durationMin: 60,
    });
    wrap(<AgendaOccurrencePage />);
    expect(await screen.findByText('Você marcou Vou. Foi?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Registrar a aula · 60 min' }));
    expect(communityAgendaApi.registerSession).toHaveBeenCalledWith('g1', 'c.cl1.2026-12-02');
    expect(await screen.findByText('Aula registrada · 60 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      '/workout/history/s1',
    );
  });
});
