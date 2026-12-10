import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaManageView, ManageOccurrence, MyGroup } from '@fatia/api-client';

vi.mock('next/navigation', () => ({
  useParams: () => ({ groupId: 'g1' }),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/org/g1/agenda',
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast }));
vi.mock('@/components/org/org-shell', () => ({
  useOrgGroup: () =>
    ({ id: 'g1', name: 'Academia Demo', role: 'OWNER', timezone: 'America/Sao_Paulo' }) as MyGroup,
}));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    // O calendário abre no mês de hoje: fixa o hoje para o teste não depender da data.
    todayIn: () => '2026-12-02',
    communityAgendaAdminApi: {
      manage: vi.fn(),
      createClass: vi.fn(),
      createEvent: vi.fn(),
      updateClass: vi.fn(),
      updateEvent: vi.fn(),
      duplicateClass: vi.fn(),
      duplicateEvent: vi.fn(),
      deleteClass: vi.fn(),
      deleteEvent: vi.fn(),
      cancel: vi.fn(),
      restore: vi.fn(),
      editOccurrence: vi.fn(),
    },
  };
});

import { communityAgendaAdminApi } from '@fatia/api-client';
import OrgAgendaPage from '../page';

const occ = (over: Partial<ManageOccurrence> = {}): ManageOccurrence => ({
  id: 'c.cl1.2026-12-02',
  kind: 'class',
  sourceId: 'cl1',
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
  status: 'PUBLISHED',
  canceled: false,
  canceledReason: null,
  edited: false,
  going: null,
  ...over,
});

const view = (occurrences: ManageOccurrence[]): AgendaManageView => ({
  groupId: 'g1',
  timezone: 'America/Sao_Paulo',
  from: '2026-11-30',
  to: '2027-01-03',
  occurrences,
  classes: [
    {
      id: 'cl1',
      title: 'Funcional',
      modality: 'Funcional',
      weekdays: [1, 3, 5],
      startMinute: 1140,
      durationMin: 60,
      hostName: 'Bruno',
      room: 'Sala 2',
      description: null,
      bookingUrl: null,
      activeFrom: '2026-11-30',
      activeUntil: null,
      status: 'PUBLISHED',
      canceledReason: null,
      postedToFeed: false,
    },
  ],
  events: [],
});

function renderPage(list: ManageOccurrence[]) {
  vi.mocked(communityAgendaAdminApi.manage).mockResolvedValue(view(list));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrgAgendaPage />
    </QueryClientProvider>,
  );
}

describe('/org/[groupId]/agenda (Pn-39, #397)', () => {
  afterEach(() => vi.clearAllMocks());

  it('o mês resume as aulas fixas, marca a cancelada, mostra eventos e rascunhos, "Aula ou evento" e "Ver como membro"', async () => {
    renderPage([
      occ(),
      occ({ id: 'c.cl2.2026-12-02', sourceId: 'cl2', title: 'Spinning', startMinute: 420 }),
      occ({ id: 'c.cl3.2026-12-02', sourceId: 'cl3', canceled: true, canceledReason: 'x' }),
      occ({ id: 'e.ev1', kind: 'event', title: 'Aulão', status: 'DRAFT', date: '2026-12-05' }),
    ]);
    expect(await screen.findByRole('button', { name: '2 aulas fixas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 cancelada hoje' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Agenda da comunidade' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aulão 19:00.*rascunho/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aula ou evento' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver como membro' })).toHaveAttribute(
      'href',
      '/community/g1/agenda',
    );
  });

  it('no celular a Agenda de hoje (Pn-M5) entra no lugar do calendário; no desktop, o calendário (#525)', async () => {
    renderPage([occ()]);
    const hoje = await screen.findByRole('region', { name: 'Agenda de hoje' });
    expect(hoje.closest('.md\\:hidden')).not.toBeNull();
    expect(communityAgendaAdminApi.manage).toHaveBeenCalledWith('g1', {
      from: '2026-12-02',
      to: '2026-12-02',
    });
    const calendario = await screen.findByRole('button', { name: '1 aula fixa' });
    expect(calendario.closest('.hidden.md\\:block')).not.toBeNull();
  });

  it('a semana mostra "menos de 5" ou "N vão", nunca nomes', async () => {
    renderPage([occ(), occ({ id: 'c.cl1.2026-12-04', date: '2026-12-04', going: 12 })]);
    await screen.findAllByRole('button', { name: /aulas? fixas?/ });
    await userEvent.click(screen.getByRole('radio', { name: 'Semana' }));
    expect(await screen.findByText(/19:00 · Bruno · menos de 5/)).toBeInTheDocument();
    expect(screen.getByText(/19:00 · Bruno · 12 vão/)).toBeInTheDocument();
  });

  it('cancelar só hoje pede o motivo e diz quantos recebem o aviso', async () => {
    vi.mocked(communityAgendaAdminApi.cancel).mockResolvedValue({ notified: null });
    renderPage([occ()]);
    await userEvent.click(await screen.findByRole('button', { name: '1 aula fixa' }));
    await userEvent.click(await screen.findByRole('button', { name: /Funcional 19:00/ }));
    const painel = await screen.findByRole('region', { name: 'Funcional' });
    expect(within(painel).getByRole('radio', { name: 'Cancelar só hoje' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(within(painel).getByText(/menos de 5 pessoas/)).toBeInTheDocument();
    await userEvent.type(within(painel).getByLabelText('Motivo'), 'Professor doente');
    await userEvent.click(within(painel).getByRole('button', { name: 'Cancelar a aula de hoje' }));
    expect(communityAgendaAdminApi.cancel).toHaveBeenCalledWith('g1', 'c.cl1.2026-12-02', {
      reason: 'Professor doente',
      scope: 'one',
    });
  });

  it('nova aula fixa: dias da semana, hora digitável, "Reservar no app da academia" e mural', async () => {
    vi.mocked(communityAgendaAdminApi.createClass).mockResolvedValue({} as never);
    renderPage([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Aula ou evento' }));
    const form = await screen.findByRole('form', { name: 'Aula ou evento' });
    await userEvent.type(within(form).getByLabelText('Nome'), 'Yoga');
    await userEvent.click(within(form).getByRole('button', { name: 'ter' }));
    await userEvent.click(within(form).getByRole('button', { name: 'qui' }));
    const hora = within(form).getByLabelText('Hora');
    await userEvent.clear(hora);
    await userEvent.type(hora, '7h30');
    await userEvent.click(within(form).getByRole('radio', { name: 'Reservar no app da academia' }));
    await userEvent.type(within(form).getByLabelText('Link da reserva'), 'https://app.example/r');
    await userEvent.click(within(form).getByRole('switch', { name: 'Publicar no mural também' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Publicar' }));
    expect(communityAgendaAdminApi.createClass).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({
        title: 'Yoga',
        modality: 'Yoga',
        weekdays: [2, 4],
        startMinute: 450,
        durationMin: 60,
        bookingUrl: 'https://app.example/r',
        publish: true,
        postToFeed: true,
      }),
    );
  });

  it('evento salvo como rascunho, sem publicar', async () => {
    vi.mocked(communityAgendaAdminApi.createEvent).mockResolvedValue({} as never);
    renderPage([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Aula ou evento' }));
    const form = await screen.findByRole('form', { name: 'Aula ou evento' });
    await userEvent.click(within(form).getByRole('radio', { name: 'Evento (uma vez)' }));
    await userEvent.type(within(form).getByLabelText('Nome'), 'Aulão de sábado');
    const data = within(form).getByLabelText('Data');
    await userEvent.clear(data);
    await userEvent.type(data, '2026-12-05');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar rascunho' }));
    expect(communityAgendaAdminApi.createEvent).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ title: 'Aulão de sábado', date: '2026-12-05', publish: false }),
    );
  });
});
