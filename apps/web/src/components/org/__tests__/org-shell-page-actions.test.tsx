import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grupo } from '@/app/(org)/org/[groupId]/__tests__/helpers';

/**
 * #536 com as páginas de verdade dentro da moldura do painel: a barra do topo
 * é contextual (Pn-*). Só usa o que já existia antes da #536 (OrgShell e as
 * páginas), para valer contra a barra antiga, que tinha sempre "Comunicado" e
 * "Novo plano" e deixava a linha de botões da página no corpo.
 */
const nav = vi.hoisted(() => ({ pathname: '/org/g1/content', push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ groupId: 'g1' }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('sonner', () => ({ toast: vi.fn() }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    groupsApi: { get: vi.fn() },
    panelApi: { counts: vi.fn(), search: vi.fn(), overview: vi.fn() },
    usersApi: { me: vi.fn() },
    announcementsApi: { settings: vi.fn(), create: vi.fn() },
    setupApi: { ...actual.setupApi, get: vi.fn(), setGuide: vi.fn() },
    contentApi: { plans: vi.fn(), tips: vi.fn(), publishPlan: vi.fn() },
  };
});

import {
  announcementsApi,
  contentApi,
  groupsApi,
  panelApi,
  setupApi,
  usersApi,
} from '@fatia/api-client';
import OrgContentPage from '@/app/(org)/org/[groupId]/content/page';
import { OrgShell } from '../org-shell';

function abrir(pagina: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const r = render(
    <QueryClientProvider client={client}>
      <OrgShell>{pagina}</OrgShell>
    </QueryClientProvider>,
  );
  /** A barra do topo do painel no computador (o `<header>` da área principal). */
  const topo = () => r.container.querySelector<HTMLElement>('main > header')!;
  /** O corpo da página, abaixo da barra do topo. */
  const corpo = () => r.container.querySelector<HTMLElement>('main > header + div')!;
  return { ...r, topo, corpo };
}

describe('Barra do topo do painel com as páginas de verdade (#536)', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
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
    vi.mocked(contentApi.plans).mockResolvedValue([]);
    vi.mocked(contentApi.tips).mockResolvedValue([]);
  });
  afterEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    nav.pathname = '/org/g1/content';
  });

  it('Planos e dicas (Pn-08): uma linha só, com as três ações da página no topo e sem as padrão', async () => {
    const { topo, corpo } = abrir(<OrgContentPage />);
    await screen.findByRole('heading', { name: 'Planos e dicas' });
    const barra = within(topo());
    expect(await barra.findByRole('link', { name: 'Nova dica' })).toBeInTheDocument();
    expect(barra.getByRole('button', { name: 'Novo plano alimentar' })).toBeInTheDocument();
    expect(barra.getByRole('button', { name: 'Novo plano de treino' })).toBeInTheDocument();
    // Nada repetido no corpo: a linha de botões da página saiu de lá.
    const pagina = within(corpo());
    expect(pagina.queryByRole('link', { name: 'Nova dica' })).toBeNull();
    expect(pagina.queryByRole('button', { name: 'Novo plano alimentar' })).toBeNull();
    expect(pagina.queryByRole('button', { name: 'Novo plano de treino' })).toBeNull();
    // "Comunicado" e "Novo plano" só existem na Visão geral (Pn-01).
    expect(barra.queryByRole('button', { name: 'Comunicado' })).toBeNull();
    expect(barra.queryByRole('link', { name: 'Novo plano' })).toBeNull();
  });

  it('página sem ações na prancha (Pn-02 Para revisar): o topo não ganha botões padrão', async () => {
    nav.pathname = '/org/g1/review';
    const { topo } = abrir(<p>revisar</p>);
    await screen.findByText('revisar');
    expect(within(topo()).queryByRole('button', { name: 'Comunicado' })).toBeNull();
    expect(within(topo()).queryByRole('link', { name: 'Novo plano' })).toBeNull();
  });
});
