import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grupo } from '@/app/(org)/org/[groupId]/__tests__/helpers';

const nav = vi.hoisted(() => ({ pathname: '/org/g1/content', push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ groupId: 'g1' }),
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    groupsApi: { get: vi.fn() },
    panelApi: { counts: vi.fn(), search: vi.fn(), overview: vi.fn() },
    usersApi: { me: vi.fn() },
    announcementsApi: { settings: vi.fn(), create: vi.fn() },
    setupApi: { ...actual.setupApi, get: vi.fn(), setGuide: vi.fn() },
  };
});

import { announcementsApi, groupsApi, panelApi, setupApi, usersApi } from '@fatia/api-client';
import { AppTopBar, TopBarProvider } from '@/components/layout/app-top-bar';
import { OrgShell } from '../org-shell';
import { OverviewActions } from '../overview-actions';
import { PanelActions } from '../panel-actions';

/** A janela do teste: largura de computador (md+) ou de celular. */
function janela(desktop: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: desktop,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function abrir(pagina: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TopBarProvider>
        <AppTopBar wide />
        <OrgShell>{pagina}</OrgShell>
      </TopBarProvider>
    </QueryClientProvider>,
  );
}

function Conteudo() {
  return (
    <>
      <h1>Planos e dicas</h1>
      <PanelActions
        mobile={
          <button type="button" aria-label="Novo plano de treino">
            +
          </button>
        }
      >
        <button type="button">Nova dica</button>
        <button type="button">Novo plano alimentar</button>
        <button type="button">Novo plano de treino</button>
      </PanelActions>
    </>
  );
}

function Membros() {
  return (
    <>
      <h1>Membros</h1>
      <PanelActions>
        <button type="button">Equipe</button>
        <button type="button">Convidar</button>
      </PanelActions>
    </>
  );
}

const barra = () => screen.getByRole('group', { name: 'Ações da página' });

describe('OrgShell: ações da página na barra do topo (#536)', () => {
  beforeEach(() => {
    vi.mocked(panelApi.counts).mockResolvedValue({
      pendingRequests: 0,
      pendingInvites: 0,
      openReports: 0,
      challengeReview: 0,
    });
    vi.mocked(usersApi.me).mockResolvedValue({
      id: 'u1',
      name: 'Bruno',
      email: 'b@d.com',
    } as never);
    vi.mocked(announcementsApi.settings).mockResolvedValue({
      pushWeeklyLimit: 3,
      pushUsedThisWeek: 0,
      emailAvailable: false,
    });
    vi.mocked(setupApi.get).mockResolvedValue({
      kind: 'GYM',
      items: [],
      done: 9,
      total: 9,
      complete: true,
      visible: false,
      brandPending: false,
      webUrl: 'http://localhost:3030/org/g1',
    });
    vi.mocked(groupsApi.get).mockResolvedValue(grupo());
    janela(true);
  });
  afterEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    nav.pathname = '/org/g1/content';
  });

  it('Conteúdo (Pn-08): as ações da página ficam na barra do topo, uma vez só, sem as padrão', async () => {
    abrir(<Conteudo />);
    await screen.findByRole('group', { name: 'Ações da página' });
    const acoes = barra();
    for (const nome of ['Nova dica', 'Novo plano alimentar', 'Novo plano de treino']) {
      expect(within(acoes).getByRole('button', { name: nome })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: nome })).toHaveLength(1);
    }
    expect(screen.queryByRole('button', { name: 'Comunicado' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Novo plano' })).toBeNull();
  });

  it('página sem ações (Pn-02 Para revisar): a barra fica só com a busca', async () => {
    nav.pathname = '/org/g1/review';
    abrir(<p>revisar</p>);
    await screen.findByText('revisar');
    expect(within(barra()).queryAllByRole('button')).toHaveLength(0);
    expect(within(barra()).queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Comunicado' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Novo plano' })).toBeNull();
  });

  it('Visão geral (Pn-01): Comunicado e Novo plano, e o Comunicado abre o editor', async () => {
    nav.pathname = '/org/g1';
    abrir(<OverviewActions />);
    const comunicado = await within(
      await screen.findByRole('group', { name: 'Ações da página' }),
    ).findByRole('button', {
      name: 'Comunicado',
    });
    expect(within(barra()).getByRole('link', { name: 'Novo plano' })).toHaveAttribute(
      'href',
      '/org/g1/content',
    );
    await userEvent.click(comunicado);
    expect(screen.getByRole('form', { name: 'Novo comunicado' })).toBeInTheDocument();
  });

  it('trocar de página troca as ações: as da página anterior saem da barra', async () => {
    const r = abrir(<Conteudo />);
    await screen.findByRole('group', { name: 'Ações da página' });
    nav.pathname = '/org/g1/members';
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    r.rerender(
      <QueryClientProvider client={client}>
        <TopBarProvider>
          <AppTopBar wide />
          <OrgShell>
            <Membros />
          </OrgShell>
        </TopBarProvider>
      </QueryClientProvider>,
    );
    expect(await within(barra()).findByRole('button', { name: 'Convidar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova dica' })).toBeNull();
  });

  it('celular (Pn-M*): sem a barra do computador, a ação de `mobile` vai para o topo do app', async () => {
    janela(false);
    abrir(<Conteudo />);
    await screen.findByRole('group', { name: 'Ações da página' });
    expect(within(barra()).queryAllByRole('button')).toHaveLength(0);
    const topo = screen.getAllByRole('banner')[0]!;
    expect(within(topo).getByRole('button', { name: 'Novo plano de treino' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova dica' })).toBeNull();
  });

  it('celular sem `mobile`: as ações ficam numa linha na própria página', async () => {
    janela(false);
    nav.pathname = '/org/g1/members';
    abrir(<Membros />);
    await screen.findByRole('group', { name: 'Ações da página' });
    expect(within(barra()).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getAllByRole('button', { name: 'Convidar' })).toHaveLength(1);
  });
});

describe('PanelActions fora do painel', () => {
  it('sem a moldura (teste de página), as ações aparecem no lugar', () => {
    render(<Membros />);
    expect(screen.getByRole('button', { name: 'Convidar' })).toBeInTheDocument();
  });
});
