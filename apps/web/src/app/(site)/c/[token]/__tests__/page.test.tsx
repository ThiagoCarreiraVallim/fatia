import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: null as null | { id: string } }));
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: async () => auth.user }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/social-targets', () => ({
  loadSocialTargets: async () => [],
  loadPasswordPolicy: async () => undefined,
}));
vi.mock('@/components/community/invite', () => ({
  InviteAccept: () => <p>aceitar</p>,
  InviteSignedOut: () => <p>criar conta pelo convite</p>,
}));

import InvitePage from '../page';

const TOKEN = 'a'.repeat(43);
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

async function renderPage(token = TOKEN, conta?: string) {
  render(
    await InvitePage({
      params: Promise.resolve({ token }),
      searchParams: Promise.resolve(conta ? { conta } : {}),
    }),
  );
}

/** A prévia (`/api/groups/invites/`) e o estado (`/api/public/invites/`). */
function api(preview: unknown, state: unknown) {
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.includes('/api/public/invites/')
        ? new Response(JSON.stringify(state), { status: 200 })
        : preview
          ? new Response(JSON.stringify(preview), { status: 200 })
          : new Response('{}', { status: 404 }),
    ),
  );
}

const PREVIEW = {
  group: { name: 'Academia Demo', brandColor: null, coverUrl: null },
  role: 'MEMBER',
  invitedBy: 'Bruno',
  memberCount: 124,
  emailBound: false,
};

describe('/c/[token] (#416, Si-02)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    auth.user = null;
  });

  it('token fora do formato nem vai à API e mostra "Código ou link inválido"', async () => {
    await renderPage('curto');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Código ou link inválido' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver a página da comunidade' })).toBeNull();
  });

  it('revogado de comunidade pública diz o motivo, mostra o nome dela e leva à página', async () => {
    api(null, { state: 'revoked', publicSlug: 'academia-demo', publicName: 'Academia Demo' });
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Este convite foi cancelado' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver a página da comunidade' })).toHaveAttribute(
      'href',
      '/academia-demo',
    );
    expect(screen.getByText('Academia Demo')).toBeInTheDocument();
  });

  it('vencido de comunidade privada não diz o nome nem oferece a página', async () => {
    api(null, { state: 'expired', publicSlug: null, publicName: null });
    await renderPage();
    expect(screen.queryByText(/Academia Demo/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Este convite venceu' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver a página da comunidade' })).toBeNull();
  });

  it('429 da API vira erro temporário, nunca "inválido" (revisão #508)', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Não deu para abrir agora' })).toBeInTheDocument();
    expect(screen.queryByText(/inválido/)).toBeNull();
  });

  it('prévia barrada e estado válido também é erro temporário', async () => {
    api(null, { state: 'valid', publicSlug: null, publicName: null });
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Não deu para abrir agora' })).toBeInTheDocument();
  });

  it('válido e sem sessão: quem convidou, o papel e os dois caminhos', async () => {
    api(PREVIEW, { state: 'valid', publicSlug: null });
    await renderPage();
    expect(screen.getByText('Bruno convidou você')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Academia Demo' })).toBeInTheDocument();
    expect(screen.getByText(/não precisa esperar aprovação/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Criar conta e entrar' })).toHaveAttribute(
      'href',
      `/c/${TOKEN}?conta=criar`,
    );
    expect(screen.getByRole('link', { name: 'Já tenho conta' })).toHaveAttribute(
      'href',
      `/login?modo=entrar&next=%2Fc%2F${TOKEN}`,
    );
  });

  it('"Criar conta e entrar" abre o cadastro do convite; com sessão, o aceite', async () => {
    api(PREVIEW, { state: 'valid', publicSlug: null });
    await renderPage(TOKEN, 'criar');
    expect(screen.getByText('criar conta pelo convite')).toBeInTheDocument();

    auth.user = { id: 'u1' };
    await renderPage();
    expect(screen.getByText('aceitar')).toBeInTheDocument();
  });
});
