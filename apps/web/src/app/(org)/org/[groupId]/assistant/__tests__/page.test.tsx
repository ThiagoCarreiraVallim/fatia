import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MyGroup, StaffAction, StaffAssistantState } from '@fatia/api-client';
import { grupo, renderWithClient } from '../../__tests__/helpers';

const ctx = vi.hoisted(() => ({ group: null as MyGroup | null }));
vi.mock('@/components/org/org-shell', () => ({ useOrgGroup: () => ctx.group }));
vi.mock('sonner', () => ({ toast: vi.fn() }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    staffAssistantApi: {
      state: vi.fn(),
      accept: vi.fn(),
      list: vi.fn(async () => []),
      get: vi.fn(),
      send: vi.fn(),
      confirm: vi.fn(),
      reject: vi.fn(),
    },
    sendsApi: { recipients: vi.fn(async () => ({ recipients: [] })) },
  };
});

import { staffAssistantApi } from '@fatia/api-client';
import StaffAssistantPage from '../page';

const estado = (p: Partial<StaffAssistantState> = {}): StaffAssistantState => ({
  canUse: true,
  accepted: true,
  acceptedAt: '2026-11-30T10:00:00Z',
  ownerEnabled: true,
  isOwner: true,
  quota: { usedPercent: 32, renewsOn: '2026-12-01', state: 'ok' },
  retentionDays: 90,
  provider: 'OpenRouter',
  ...p,
});

const acao = (p: Partial<StaffAction> = {}): StaffAction => ({
  id: 'a1',
  kind: 'send_plan',
  status: 'PENDING',
  plan: { id: 't1', title: 'Mobilidade 15 min', kind: 'WORKOUT' },
  recipients: [
    { membershipId: 'm1', name: 'Hugo Matos' },
    { membershipId: 'm2', name: 'Diego Lima' },
  ],
  createdAt: '2026-12-01T12:00:00Z',
  decidedAt: null,
  error: null,
  expired: false,
  ...p,
});

function abrir(st: StaffAssistantState, role: MyGroup['role'] = 'OWNER') {
  ctx.group = grupo({ role });
  vi.mocked(staffAssistantApi.state).mockResolvedValue(st);
  return renderWithClient(<StaffAssistantPage />);
}

describe('painel › assistente da equipe (#411)', () => {
  afterEach(() => vi.clearAllMocks());

  it('sem acesso: diz por quê e leva à Equipe', async () => {
    abrir(estado({ canUse: false, accepted: false, quota: null }), 'RECEPTION');
    expect(await screen.findByText('Seu papel não usa o assistente')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver Equipe e permissões' })).toHaveAttribute(
      'href',
      '/org/g1/team',
    );
  });

  it('primeira vez (Pn-36b): o aceite liga o assistente', async () => {
    vi.mocked(staffAssistantApi.accept).mockResolvedValue(estado());
    abrir(estado({ accepted: false, acceptedAt: null }));
    expect(
      await screen.findByText(/Números de grupo só com 5 pessoas ou mais/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o assistente' }));
    await waitFor(() => expect(staffAssistantApi.accept).toHaveBeenCalledWith('g1'));
    expect(await screen.findByText('O que você quer saber hoje?')).toBeInTheDocument();
  });

  it('o profissional espera o dono ligar', async () => {
    abrir(estado({ accepted: false, isOwner: false, ownerEnabled: false }), 'PROFESSIONAL');
    expect(await screen.findByText(/O dono da comunidade ainda não ligou/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ligar o assistente' })).toBeNull();
  });

  it('vazio com 4 sugestões, a cota do mês e o painel de ferramentas', async () => {
    abrir(estado());
    expect(await screen.findByText('Quem perdeu o ritmo?')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /\?|Manda/ }).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText('32%')).toBeInTheDocument();
    expect(screen.getByText('renova 1 dez · histórico guardado 90 dias')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ferramentas' }));
    expect(screen.getByText('Ferramentas do assistente da equipe')).toBeInTheDocument();
    expect(screen.getByText(/Nunca faz/)).toBeInTheDocument();
  });

  it('o cartão de ação só envia no "Confirmar e enviar"', async () => {
    abrir(estado());
    vi.mocked(staffAssistantApi.send).mockResolvedValue({
      conversationId: 'c1',
      title: 'Manda o Mobilidade',
      message: {
        id: 'm',
        role: 'assistant',
        content: 'Montei o envio. Confira e confirme:',
        steps: [
          { tool: 'find_members', label: 'Pessoas que você acompanha', ok: true },
          { tool: 'propose_send_plan', label: 'Enviar plano', ok: true },
        ],
        cards: [{ type: 'action', action: acao() }],
        createdAt: '2026-12-01T12:00:00Z',
      },
    });
    vi.mocked(staffAssistantApi.confirm).mockResolvedValue(
      acao({ status: 'CONFIRMED', decidedAt: '2026-12-01T12:16:00Z' }),
    );
    await userEvent.type(
      await screen.findByLabelText('Mensagem para o assistente'),
      'manda o Mobilidade para o Hugo e o Diego{Enter}',
    );
    expect(await screen.findByText('Consultei 2 coisas')).toBeInTheDocument();
    expect(screen.getByText('Hugo Matos e Diego Lima')).toBeInTheDocument();
    expect(staffAssistantApi.confirm).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar e enviar' }));
    await waitFor(() => expect(staffAssistantApi.confirm).toHaveBeenCalledWith('g1', 'a1'));
    expect(await screen.findByText(/Confirmado · enviado às/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmar e enviar' })).toBeNull();
  });

  it('a resposta aparece uma vez só depois que a conversa recarrega do servidor', async () => {
    abrir(estado());
    const pergunta = {
      id: 'srv-u1',
      role: 'user' as const,
      content: 'Quem perdeu o ritmo?',
      steps: [],
      cards: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    const resposta = {
      id: 'srv-a1',
      role: 'assistant' as const,
      content: 'brenno7 está há 20 dias sem registrar treino.',
      steps: [],
      cards: [],
      createdAt: '2026-12-01T12:00:05Z',
    };
    vi.mocked(staffAssistantApi.send).mockResolvedValue({
      conversationId: 'c1',
      title: 'Quem perdeu o ritmo?',
      message: resposta,
    });
    // O servidor já guarda a pergunta e a resposta: é o que o GET devolve.
    vi.mocked(staffAssistantApi.get).mockResolvedValue({
      id: 'c1',
      title: 'Quem perdeu o ritmo?',
      messages: [pergunta, resposta],
    });
    await userEvent.type(
      await screen.findByLabelText('Mensagem para o assistente'),
      'Quem perdeu o ritmo?{Enter}',
    );
    expect(await screen.findByText(resposta.content)).toBeInTheDocument();
    await waitFor(() => expect(staffAssistantApi.get).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getAllByText(resposta.content)).toHaveLength(1);
    expect(
      screen.getAllByText('Quem perdeu o ritmo?', { selector: 'p, div, span' }).length,
    ).toBeLessThanOrEqual(2);
  });
});
