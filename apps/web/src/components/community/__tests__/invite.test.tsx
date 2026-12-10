import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InvitePreview } from '@fatia/api-client';

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: nav.replace }) }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    groupsApi: { acceptInvite: vi.fn(), declineInvite: vi.fn() },
    usersApi: { me: vi.fn() },
  };
});

import { ApiError, groupsApi, usersApi } from '@fatia/api-client';
import { InviteAccept, InviteSignedOut } from '../invite';

const PREVIEW: InvitePreview = {
  group: { id: 'g1', name: 'Academia Demo', description: 'Treino e boa comida', type: 'SPONSORED' },
  role: 'MEMBER',
  invitedBy: 'Ana',
  team: [{ name: 'Ana', role: 'OWNER' }],
  memberCount: 12,
  emailBound: false,
  expiresAt: '2026-10-24T00:00:00Z',
  requiredSharingScopes: [],
  activeChallenge: null,
};
const TOKEN = 'a'.repeat(43);

function renderAccept(preview: InvitePreview = PREVIEW) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <InviteAccept token={TOKEN} preview={preview} />
    </QueryClientProvider>,
  );
}

describe('convite', () => {
  afterEach(() => vi.clearAllMocks());
  beforeEach(() => {
    vi.mocked(usersApi.me).mockResolvedValue({
      onboardedAt: '2026-10-01T00:00:00Z',
      onboardingStep: null,
    } as never);
  });

  it('sem sessão (Onb-01a): capa da comunidade, quem convidou e a conta, voltando ao link', () => {
    render(<InviteSignedOut token={TOKEN} preview={PREVIEW} socialTargets={['google', 'apple']} />);
    expect(screen.getByRole('heading', { name: 'Academia Demo' })).toBeInTheDocument();
    expect(screen.getByText('Ana te convidou')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Crie sua conta para entrar' })).toBeInTheDocument();
    // Onb-01a: rótulos visíveis e a senha na própria tela (#541).
    expect(screen.getByText('Seu nome', { selector: 'label, span' })).toBeVisible();
    expect(screen.getByLabelText('Senha')).toHaveAttribute('placeholder', '8+ caracteres');
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute(
      'href',
      `/login?modo=entrar&next=%2Fc%2F${TOKEN}`,
    );
    expect(screen.getByRole('link', { name: 'Google' })).toHaveAttribute(
      'href',
      `/api/logto/sign-in?next=%2Fc%2F${TOKEN}&social=google`,
    );
  });

  it('o cadastro do convite pede o código aqui e volta ao link no fim (#541)', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        calls.push({ url, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );
    render(<InviteSignedOut token={TOKEN} preview={PREVIEW} socialTargets={[]} />);
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'Corr3ta-Cavalo-Bateria');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByLabelText('Código do e-mail')).toBeVisible();
    expect(calls[0]).toEqual({ url: '/api/auth/sign-up-code', body: { email: 'ana@ex.com' } });
    await userEvent.type(screen.getByLabelText('Código do e-mail'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]!.body).toMatchObject({ next: `/c/${TOKEN}` });
    vi.unstubAllGlobals();
  });

  it('o convite sai na cor e com a capa da comunidade (#413)', () => {
    const { container } = render(
      <InviteSignedOut
        token={TOKEN}
        preview={{
          ...PREVIEW,
          group: {
            ...PREVIEW.group,
            brandColor: '#1d4ed8',
            coverUrl: 'https://cdn.test/capa.jpg',
          },
        }}
        socialTargets={[]}
      />,
    );
    const raiz = container.firstElementChild as HTMLElement;
    // #1d4ed8 em HSL: 224 76% 48%.
    expect(raiz.style.getPropertyValue('--brand')).toMatch(/^224(\.\d+)? /);
    expect(container.querySelector('img[src="https://cdn.test/capa.jpg"]')).not.toBeNull();
  });

  it('sem cor nem capa: a cor padrão, sem imagem', () => {
    const { container } = render(
      <InviteSignedOut token={TOKEN} preview={PREVIEW} socialTargets={[]} />,
    );
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--brand')).toMatch(
      /^2[0-9](\.\d+)? /,
    );
    expect(container.querySelector('img')).toBeNull();
  });

  it('conta com o onboarding por fazer vai às boas-vindas da comunidade (#371)', async () => {
    vi.mocked(usersApi.me).mockResolvedValue({ onboardedAt: null, onboardingStep: null } as never);
    renderAccept();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(`/onboarding?convite=${TOKEN}`));
  });

  it('aceita com o que a pessoa marcou e leva à comunidade', async () => {
    vi.mocked(groupsApi.acceptInvite).mockResolvedValue({
      membershipId: 'm1',
      groupId: 'g1',
      status: 'ACTIVE',
      role: 'MEMBER',
      revokedLinks: 0,
    });
    renderAccept();
    await userEvent.click(screen.getByRole('checkbox', { name: /Treino/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }));

    expect(groupsApi.acceptInvite).toHaveBeenCalledWith(TOKEN, {
      scopes: ['WORKOUT'],
      statsOptIn: false,
    });
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/community/g1'));
  });

  it('quem já é membro vai direto à comunidade, sem erro', async () => {
    vi.mocked(groupsApi.acceptInvite).mockRejectedValue(
      new ApiError('Você já faz parte desta comunidade', 409, { groupId: 'g1' }),
    );
    renderAccept();
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/community/g1'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('convite que não vale para esta conta mostra a frase neutra', async () => {
    vi.mocked(groupsApi.acceptInvite).mockRejectedValue(new ApiError('Invite not found', 404));
    renderAccept();
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/não pode ser usado/);
  });

  it('o obrigatório vem marcado e travado, e o 409 mostra o que falta', async () => {
    vi.mocked(groupsApi.acceptInvite).mockRejectedValue(
      new ApiError('Para entrar nesta comunidade é preciso compartilhar: Metas.', 409),
    );
    renderAccept({ ...PREVIEW, requiredSharingScopes: ['WORKOUT'] });
    const treino = screen.getByRole('checkbox', { name: /Treino/ });
    expect(treino).toBeChecked();
    expect(treino).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }));
    expect(groupsApi.acceptInvite).toHaveBeenCalledWith(TOKEN, {
      scopes: ['WORKOUT'],
      statsOptIn: false,
    });
    // O dono passou a exigir Metas depois que o convite abriu: a frase do
    // servidor, e não um "tente de novo" que daria o mesmo erro.
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Para entrar nesta comunidade é preciso compartilhar: Metas.',
    );
  });

  describe('convite da equipe (#372, Onb-E1)', () => {
    const EQUIPE: InvitePreview = {
      ...PREVIEW,
      role: 'PROFESSIONAL',
      invitedBy: 'Bruno Lima',
      group: { ...PREVIEW.group, brandColor: '#ff7a1a' },
    };

    it('mostra quem convidou, o papel e as 3 permissões; aceitar leva ao "O que você vê"', async () => {
      vi.mocked(groupsApi.acceptInvite).mockResolvedValue({ groupId: 'g1' } as never);
      renderAccept(EQUIPE);
      expect(await screen.findByText('Bruno te convidou para a equipe')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Academia Demo' })).toBeInTheDocument();
      expect(screen.getByText('Profissional')).toBeInTheDocument();
      expect(screen.getByText('Instrutor, personal ou nutricionista')).toBeInTheDocument();
      for (const p of [
        'Ficha dos seus alunos',
        'Publicar planos, dicas e desafios',
        'Para revisar e alunos em risco',
      ]) {
        expect(screen.getByText(p)).toBeInTheDocument();
      }
      // Equipe não escolhe o que compartilhar: o cartão de consentimento é do membro.
      expect(screen.queryByRole('checkbox')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }));
      expect(groupsApi.acceptInvite).toHaveBeenCalledWith(TOKEN, { scopes: [], statsOptIn: false });
      await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/org/g1/review/what-you-see'));
    });

    it('recusar avisa o dono e mostra o estado recusado', async () => {
      vi.mocked(groupsApi.declineInvite).mockResolvedValue({ declined: true } as never);
      // Só o convite nominal (por e-mail) se recusa: é o caso real.
      renderAccept({ ...EQUIPE, emailBound: true });
      await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
      expect(groupsApi.declineInvite).toHaveBeenCalledWith(TOKEN);
      expect(await screen.findByRole('heading', { name: 'Convite recusado' })).toBeInTheDocument();
      expect(
        screen.getByText(
          'Bruno vai ver que você recusou. Se mudar de ideia, peça um novo convite.',
        ),
      ).toBeInTheDocument();
      expect(groupsApi.acceptInvite).not.toHaveBeenCalled();
    });

    it('convite de equipe por link (sem e-mail) não oferece "Recusar": a API não deixa', async () => {
      renderAccept({ ...EQUIPE, emailBound: false });
      expect(await screen.findByRole('button', { name: 'Aceitar e entrar' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Recusar' })).toBeNull();
    });

    it('outro papel da equipe vai ao painel', async () => {
      vi.mocked(groupsApi.acceptInvite).mockResolvedValue({ groupId: 'g1' } as never);
      renderAccept({ ...EQUIPE, role: 'RECEPTION' });
      expect(await screen.findByText('Recepção')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }));
      await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/org/g1'));
    });
  });
});
