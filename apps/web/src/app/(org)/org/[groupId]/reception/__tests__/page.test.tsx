import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  type CheckinQr,
  type MyGroup,
  type ReceptionView,
  type ReceptionVisit,
} from '@fatia/api-client';
import { grupo, membro, renderWithClient } from '../../__tests__/helpers';

const ctx = vi.hoisted(() => ({ group: null as MyGroup | null, toast: vi.fn() }));
vi.mock('@/components/org/org-shell', () => ({ useOrgGroup: () => ctx.group }));
vi.mock('sonner', () => ({ toast: ctx.toast }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    checkinApi: { qr: vi.fn(), reception: vi.fn(), manual: vi.fn() },
    orgApi: { members: vi.fn(), approve: vi.fn(), removeMember: vi.fn() },
  };
});

import { checkinApi, orgApi } from '@fatia/api-client';
import OrgReceptionPage from '../page';

const visita = (p: Partial<ReceptionVisit> & { name: string }): ReceptionVisit => ({
  visitId: `v-${p.name}`,
  membershipId: `m-${p.name}`,
  avatarUrl: null,
  at: '2026-11-30T21:04:00Z',
  time: '18:04',
  nthInMonth: 9,
  source: 'QR',
  registeredBy: null,
  ...p,
});

const horas = Array.from({ length: 24 }, (_, hour) => ({
  hour,
  count: hour === 18 ? 18 : hour === 7 ? 14 : hour >= 6 && hour <= 22 ? 3 : 0,
}));

const RECEPCAO: ReceptionView = {
  community: { id: 'g1', name: 'Academia Demo', timezone: 'America/Sao_Paulo' },
  today: 47,
  month: 1912,
  perActiveMember: 19.7,
  presentEstimate: 23,
  byHour: horas,
  peakHour: 18,
  last: [
    visita({ name: 'Gabi Torres' }),
    visita({ name: 'Lia Prado', nthInMonth: 1, time: '17:51' }),
    visita({ name: 'Marcos Reis', source: 'MANUAL', registeredBy: 'Bruno', nthInMonth: 3 }),
  ],
};

let qrN = 0;
const novoQr = (): CheckinQr => {
  qrN += 1;
  return {
    token: `t${qrN}`,
    url: `https://fatia.app/checkin/g1?t=t${qrN}`,
    expiresAt: new Date(Date.now() + 30_000).toISOString(),
    ttlSeconds: 30,
  };
};

function preparar(p: Partial<MyGroup> = {}) {
  ctx.group = grupo({ actions: undefined, ...p });
  vi.mocked(checkinApi.qr).mockImplementation(async () => novoQr());
  vi.mocked(checkinApi.reception).mockResolvedValue(RECEPCAO);
  vi.mocked(checkinApi.manual).mockResolvedValue({
    visitId: 'v9',
    community: { id: 'g1', name: 'Academia Demo' },
    at: '2026-11-30T21:10:00Z',
    time: '18:10',
    nthInMonth: 4,
    alreadyRegistered: false,
    source: 'MANUAL',
  });
  vi.mocked(orgApi.members).mockResolvedValue([
    membro({ name: 'Carla Souza' }),
    membro({ name: 'Diego Lima' }),
    membro({ name: 'Nina Pedido', status: 'INVITED', membershipId: 'm-nina' }),
  ]);
  vi.mocked(orgApi.approve).mockResolvedValue({} as never);
  vi.mocked(orgApi.removeMember).mockResolvedValue({} as never);
}

function abrir(p: Partial<MyGroup> = {}) {
  preparar(p);
  return renderWithClient(<OrgReceptionPage />);
}

describe('painel › recepção e check-in (#390, Pn-20)', () => {
  beforeEach(() => {
    qrN = 0;
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('título, QR, regras só informativas e os quatro indicadores', async () => {
    abrir();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Recepção e check-in' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/nunca dados de treino, corpo ou alimentação/)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'QR de check-in' })).toBeInTheDocument();
    expect(
      screen.getByText(/foto do QR não serve para fazer check-in de casa/),
    ).toBeInTheDocument();

    const regras = screen.getByRole('list', { name: 'Regras do check-in' });
    expect(regras).toHaveTextContent('Um QR novo a cada 30 s');
    expect(regras).toHaveTextContent('1 visita por dia por pessoa, no fuso da comunidade');
    expect(regras).not.toHaveTextContent(/localização/);
    // Sem chave na API: nada de botão de ligar ou desligar.
    expect(within(regras).queryByRole('button')).toBeNull();
    expect(within(regras).queryByRole('switch')).toBeNull();

    const kpis = await screen.findByRole('list', { name: 'Indicadores da recepção' });
    expect(kpis).toHaveTextContent('Visitas hoje');
    expect(kpis).toHaveTextContent('47');
    expect(kpis).toHaveTextContent('pico entre 18h e 19h');
    expect(kpis).toHaveTextContent('~23');
    expect(kpis).toHaveTextContent('estimado pelas últimas 2 h');
    expect(kpis).toHaveTextContent('1.912');
    expect(kpis).toHaveTextContent('19,7 por membro ativo');
    expect(within(kpis).getByText('Pedidos para entrar').parentElement).toHaveTextContent('1');
  });

  it('últimas visitas: primeira visita e registro à mão; o gráfico destaca o pico', async () => {
    abrir();
    const lista = await screen.findByRole('list', { name: 'Últimas visitas' });
    const lia = within(lista).getByText('Lia Prado').closest('li')!;
    expect(lia).toHaveTextContent('primeira visita');
    expect(lia).toHaveTextContent('17:51');
    const marcos = within(lista).getByText('Marcos Reis').closest('li')!;
    expect(marcos).toHaveTextContent('registrado à mão por Bruno');
    expect(within(lista).getByText('Gabi Torres').closest('li')).toHaveTextContent(
      '9ª visita no mês',
    );

    const barras = screen.getByRole('list', { name: 'Visitas por hora hoje' });
    const pico = within(barras).getByText('18h: 18 visitas, pico').closest('li')!;
    expect(pico.querySelector('[data-peak="true"]')).not.toBeNull();
  });

  it('registrar à mão: escolhe o membro ativo da lista e chama a API com o membershipId', async () => {
    abrir();
    const busca = await screen.findByRole('combobox', { name: /Registrar visita à mão/ });
    const registrar = screen.getByRole('button', { name: 'Registrar' });
    expect(registrar).toBeDisabled();
    await userEvent.type(busca, 'car');
    // Pedido para entrar não é membro ativo: não aparece na busca.
    await userEvent.click(await screen.findByRole('option', { name: 'Carla Souza' }));
    expect(screen.queryByRole('option', { name: /Nina/ })).toBeNull();
    await userEvent.click(registrar);
    await waitFor(() => expect(checkinApi.manual).toHaveBeenCalledWith('g1', 'm-Carla Souza'));
    expect(ctx.toast).toHaveBeenCalledWith('Visita registrada · Carla Souza · 4ª visita no mês');
  });

  it('renova o QR a cada 25 s e conta os segundos', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    abrir();
    const qr = await screen.findByRole('img', { name: 'QR de check-in' });
    expect(qr).toHaveAttribute('data-url', 'https://fatia.app/checkin/g1?t=t1');
    expect(screen.getAllByText(/Renova em 25 s/).length).toBeGreaterThan(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(screen.getAllByText(/Renova em 20 s/).length).toBeGreaterThan(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_500);
    });
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'QR de check-in' })).toHaveAttribute(
        'data-url',
        'https://fatia.app/checkin/g1?t=t2',
      ),
    );
    expect(checkinApi.qr).toHaveBeenCalledTimes(2);
  });

  it('tela cheia: pede a Fullscreen API, mostra só o QR e o nome; Esc sai', async () => {
    const request = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: request,
    });
    abrir();
    await screen.findByRole('img', { name: 'QR de check-in' });
    await userEvent.click(screen.getByRole('button', { name: 'Abrir em tela cheia' }));
    expect(request).toHaveBeenCalled();
    const tela = screen.getByRole('dialog', { name: 'QR de check-in em tela cheia' });
    expect(within(tela).getByText('Academia Demo')).toBeInTheDocument();
    expect(within(tela).getByRole('img', { name: 'QR de check-in' })).toBeInTheDocument();
    expect(within(tela).getByText(/Renova em \d+ s/)).toBeInTheDocument();
    expect(within(tela).queryByText('Últimas visitas')).toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'QR de check-in em tela cheia' })).toBeNull();
    delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen;
  });

  it('tela cheia sem a Fullscreen API: cai no overlay fixo e o botão sai', async () => {
    abrir();
    await screen.findByRole('img', { name: 'QR de check-in' });
    await userEvent.click(screen.getByRole('button', { name: 'Abrir em tela cheia' }));
    const tela = screen.getByRole('dialog', { name: 'QR de check-in em tela cheia' });
    expect(tela.className).toMatch(/fixed/);
    await userEvent.click(within(tela).getByRole('button', { name: 'Sair da tela cheia' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pedidos para entrar: aprovar e recusar; a recepção aprova mas não recusa', async () => {
    const { unmount } = abrir();
    const card = await screen.findByRole('region', { name: 'Pedidos para entrar' });
    await userEvent.click(within(card).getByRole('button', { name: 'Aprovar Nina Pedido' }));
    await waitFor(() => expect(orgApi.approve).toHaveBeenCalledWith('g1', 'm-nina', 'MEMBER'));
    await userEvent.click(within(card).getByRole('button', { name: 'Recusar Nina Pedido' }));
    await waitFor(() => expect(orgApi.removeMember).toHaveBeenCalledWith('g1', 'm-nina'));
    unmount();

    abrir({ role: 'RECEPTION' });
    const card2 = await screen.findByRole('region', { name: 'Pedidos para entrar' });
    expect(within(card2).getByRole('button', { name: 'Aprovar Nina Pedido' })).toBeInTheDocument();
    expect(within(card2).queryByRole('button', { name: 'Recusar Nina Pedido' })).toBeNull();
  });

  it('o profissional não abre a recepção', () => {
    abrir({ role: 'PROFESSIONAL' });
    expect(screen.getByText('A recepção é do dono, do admin e da recepção')).toBeInTheDocument();
    expect(checkinApi.reception).not.toHaveBeenCalled();
  });

  it('403 da API aparece com a mensagem dela', async () => {
    preparar();
    const negado = new ApiError('Sem permissão para ver a recepção', 403);
    vi.mocked(checkinApi.reception).mockRejectedValue(negado);
    vi.mocked(checkinApi.qr).mockRejectedValue(negado);
    renderWithClient(<OrgReceptionPage />);
    expect(
      (await screen.findAllByText('Sem permissão para ver a recepção')).length,
    ).toBeGreaterThan(0);
  });
});
