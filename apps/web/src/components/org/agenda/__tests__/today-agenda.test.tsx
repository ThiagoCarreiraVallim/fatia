import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaManageView, ManageOccurrence, MyGroup } from '@fatia/api-client';

const toast = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    todayIn: () => '2026-12-02',
    communityAgendaAdminApi: { manage: vi.fn(), cancel: vi.fn() },
  };
});

import { communityAgendaAdminApi } from '@fatia/api-client';
import { TodayAgenda } from '../today-agenda';

const g = { id: 'g1', name: 'Academia Demo', timezone: 'America/Sao_Paulo' } as MyGroup;
const later = new Date(Date.now() + 3_600_000).toISOString();
const earlier = new Date(Date.now() - 3_600_000).toISOString();

const occ = (over: Partial<ManageOccurrence> = {}): ManageOccurrence => ({
  id: 'c.cl1.2026-12-02',
  kind: 'class',
  sourceId: 'cl1',
  title: 'Muay thai',
  modality: 'Luta',
  date: '2026-12-02',
  startMinute: 1230,
  startsAt: later,
  endsAt: later,
  durationMin: 60,
  hostName: 'Caio',
  room: 'Tatame',
  location: null,
  online: false,
  status: 'PUBLISHED',
  canceled: false,
  canceledReason: null,
  edited: false,
  going: 8,
  ...over,
});

const view = (occurrences: ManageOccurrence[]): AgendaManageView => ({
  groupId: 'g1',
  timezone: 'America/Sao_Paulo',
  from: '2026-12-02',
  to: '2026-12-02',
  occurrences,
  classes: [],
  events: [],
});

function renderToday(list: ManageOccurrence[], onNew = vi.fn()) {
  vi.mocked(communityAgendaAdminApi.manage).mockResolvedValue(view(list));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TodayAgenda group={g} onNew={onNew} />
    </QueryClientProvider>,
  );
  return onNew;
}

describe('TodayAgenda (Pn-M5, #525)', () => {
  afterEach(() => vi.clearAllMocks());

  it('pede só o dia de hoje e mostra o cabeçalho com a data e a comunidade', async () => {
    const onNew = renderToday([occ()]);
    const region = await screen.findByRole('region', { name: 'Agenda de hoje' });
    expect(within(region).getByText('qua, 2 dez · Academia Demo')).toBeInTheDocument();
    expect(communityAgendaAdminApi.manage).toHaveBeenCalledWith('g1', {
      from: '2026-12-02',
      to: '2026-12-02',
    });
    await userEvent.click(within(region).getByRole('button', { name: 'Nova aula ou evento' }));
    expect(onNew).toHaveBeenCalled();
  });

  it('lista na ordem da hora, com quem conduz, a sala e o "vou" só com 5 ou mais', async () => {
    renderToday([
      occ(),
      occ({
        id: 'c.cl2.2026-12-02',
        title: 'Spinning',
        startMinute: 420,
        hostName: 'Marina',
        room: 'Sala 1',
        going: null,
        startsAt: earlier,
        endsAt: earlier,
      }),
      occ({ id: 'e.ev1', kind: 'event', title: 'Rascunho', status: 'DRAFT' }),
    ]);
    const list = await screen.findByRole('list', { name: 'Aulas e eventos de hoje' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('07:00');
    expect(rows[0]).toHaveTextContent('Spinning');
    expect(rows[0]).toHaveTextContent('Marina · Sala 1');
    expect(rows[0]).toHaveTextContent('—vou');
    // Já terminou: não tem o que cancelar.
    expect(within(rows[0]!).queryByRole('button', { name: /Cancelar/ })).toBeNull();
    expect(rows[1]).toHaveTextContent('20:30');
    expect(rows[1]).toHaveTextContent('Caio · Tatame');
    expect(rows[1]).toHaveTextContent('8vou');
    expect(within(rows[1]!).getByRole('button', { name: 'Cancelar Muay thai' })).toBeEnabled();
  });

  it('a aula cancelada fica riscada, com o motivo e sem botão', async () => {
    renderToday([occ({ canceled: true, canceledReason: 'Tatame em manutenção' })]);
    const list = await screen.findByRole('list', { name: 'Aulas e eventos de hoje' });
    expect(within(list).getByText('Muay thai')).toHaveClass('line-through');
    expect(within(list).getByText('cancelada hoje · Tatame em manutenção')).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: /Cancelar/ })).toBeNull();
  });

  it('cancelar só hoje: confirmação com motivo, quantos recebem o aviso e Voltar', async () => {
    const user = userEvent.setup();
    vi.mocked(communityAgendaAdminApi.cancel).mockResolvedValue({ notified: 8 });
    renderToday([occ()]);
    await user.click(await screen.findByRole('button', { name: 'Cancelar Muay thai' }));
    let card = screen.getByRole('form', { name: 'Cancelar Muay thai só hoje?' });
    expect(
      within(card).getByText('Avisamos por push as 8 pessoas que marcaram Vou nesta aula.'),
    ).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Voltar' }));
    expect(screen.queryByRole('form', { name: 'Cancelar Muay thai só hoje?' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Cancelar Muay thai' }));
    card = screen.getByRole('form', { name: 'Cancelar Muay thai só hoje?' });
    const confirm = within(card).getByRole('button', { name: 'Cancelar aula' });
    expect(confirm).toBeDisabled();
    await user.type(within(card).getByLabelText('Motivo'), 'Tatame em manutenção');
    await user.click(confirm);
    await waitFor(() =>
      expect(communityAgendaAdminApi.cancel).toHaveBeenCalledWith('g1', 'c.cl1.2026-12-02', {
        reason: 'Tatame em manutenção',
        scope: 'one',
      }),
    );
    expect(toast).toHaveBeenCalledWith('Muay thai cancelada hoje. Quem marcou Vou foi avisado.');
  });

  it('dia sem nada publicado', async () => {
    renderToday([]);
    expect(await screen.findByText('Nada na agenda hoje')).toBeInTheDocument();
  });
});
