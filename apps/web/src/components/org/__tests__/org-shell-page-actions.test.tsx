import { fireEvent, render, screen, within } from '@testing-library/react';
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
    announcementsApi: { settings: vi.fn(), create: vi.fn(), recent: vi.fn(), list: vi.fn() },
    moderationApi: { polls: vi.fn(), reports: vi.fn(), removed: vi.fn(), bans: vi.fn() },
    feedApi: { list: vi.fn() },
    communityAgendaAdminApi: { manage: vi.fn() },
    setupApi: { ...actual.setupApi, get: vi.fn(), setGuide: vi.fn() },
    contentApi: { plans: vi.fn(), tips: vi.fn(), publishPlan: vi.fn() },
    sendsApi: { recipients: vi.fn(), send: vi.fn() },
  };
});

import {
  announcementsApi,
  communityAgendaAdminApi,
  moderationApi,
  contentApi,
  feedApi,
  groupsApi,
  panelApi,
  sendsApi,
  setupApi,
  usersApi,
  type PlanTemplate,
} from '@fatia/api-client';
import { AppTopBar, TopBarProvider } from '@/components/layout/app-top-bar';
import OrgAgendaPage from '@/app/(org)/org/[groupId]/agenda/page';
import OrgAnnouncementsPage from '@/app/(org)/org/[groupId]/announcements/page';
import OrgContentPage from '@/app/(org)/org/[groupId]/content/page';
import OrgModerationPage from '@/app/(org)/org/[groupId]/moderation/page';
import { OrgShell } from '../org-shell';

function abrir(pagina: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const r = render(
    <QueryClientProvider client={client}>
      <TopBarProvider>
        <AppTopBar wide />
        <OrgShell>{pagina}</OrgShell>
      </TopBarProvider>
    </QueryClientProvider>,
  );
  /** A barra do topo do painel no computador (o `<header>` da área principal). */
  const topo = () => r.container.querySelector<HTMLElement>('main > header')!;
  /** O corpo da página, abaixo da barra do topo. */
  const corpo = () => r.container.querySelector<HTMLElement>('main > header + div')!;
  /** O topo do app no celular (a barra das telas empurradas, `AppTopBar`). */
  const app = () => screen.getAllByRole('banner')[0]!;
  return { ...r, topo, corpo, app };
}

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

const plano = (p: Partial<PlanTemplate> = {}): PlanTemplate => ({
  id: 't1',
  kind: 'WORKOUT',
  title: 'Treino A',
  description: null,
  level: 'beginner',
  cover: null,
  authorName: 'Helena',
  authorRole: 'PROFESSIONAL',
  publishedAt: null,
  updatedAt: '2026-10-17T00:00:00Z',
  exercises: [
    {
      exerciseId: 1,
      hasGuide: false,
      name: 'Supino',
      muscleGroup: 'peito',
      targetSets: 3,
      targetReps: '10',
    },
  ],
  goals: null,
  meals: [],
  adoptedPlanId: null,
  sourcePlanId: 'p1',
  canEdit: true,
  ...p,
});

describe('Barra do topo do painel com as páginas de verdade (#536)', () => {
  beforeEach(() => {
    janela(true);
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
    await screen.findByText(/Sua biblioteca/);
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

  it('Planos e dicas com o painel lateral aberto (Pn-08b, `.hx`): fica só o primário no topo', async () => {
    vi.mocked(contentApi.plans).mockResolvedValue([plano()]);
    vi.mocked(sendsApi.recipients).mockResolvedValue({ recipients: [] });
    const { topo, corpo } = abrir(<OrgContentPage />);
    await screen.findByText(/Sua biblioteca/);
    const barra = within(topo());
    expect(await barra.findByRole('link', { name: 'Nova dica' })).toBeInTheDocument();
    fireEvent.click(
      await within(corpo()).findByRole('button', { name: 'Enviar “Treino A” para alunos' }),
    );
    expect(
      await screen.findByRole('complementary', { name: 'Enviar “Treino A”' }),
    ).toBeInTheDocument();
    expect(barra.queryByRole('link', { name: 'Nova dica' })).toBeNull();
    expect(barra.queryByRole('button', { name: 'Novo plano alimentar' })).toBeNull();
    expect(barra.getByRole('button', { name: 'Novo plano de treino' })).toBeInTheDocument();
  });

  it('Planos e dicas no celular (390): o verde no topo do app e uma linha só na página', async () => {
    janela(false);
    const { app, corpo } = abrir(<OrgContentPage />);
    await screen.findByText(/Sua biblioteca/);
    // O primário vira o botão-ícone verde do topo do app (como nas Pn-M*).
    expect(within(app()).getByRole('button', { name: 'Novo plano de treino' })).toBeInTheDocument();
    // Os outros dois ficam juntos numa linha que não quebra, sem repetir o primário.
    const pagina = within(corpo());
    const dica = pagina.getByRole('link', { name: 'Nova dica' });
    const linha = dica.closest('[data-panel-actions]')!;
    expect(linha).not.toBeNull();
    expect(linha.className).toMatch(/flex-nowrap/);
    expect(
      within(linha as HTMLElement).getByRole('button', { name: 'Novo plano alimentar' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Novo plano de treino' })).toHaveLength(1);
  });

  it('Comunicados e enquetes no celular (390): o verde no topo do app e uma linha só na página', async () => {
    janela(false);
    nav.pathname = '/org/g1/announcements';
    vi.mocked(announcementsApi.recent).mockResolvedValue([]);
    vi.mocked(announcementsApi.list).mockResolvedValue([]);
    vi.mocked(moderationApi.polls).mockResolvedValue([]);
    const { app, corpo } = abrir(<OrgAnnouncementsPage />);
    await screen.findByRole('link', { name: 'Ver no mural' });
    const mural = within(corpo()).getByRole('link', { name: 'Ver no mural' });
    expect(within(app()).getByRole('button', { name: 'Novo comunicado' })).toBeInTheDocument();
    const linha = mural.closest('[data-panel-actions]') as HTMLElement;
    expect(linha.className).toMatch(/flex-nowrap/);
    expect(within(linha).getByRole('button', { name: 'Nova enquete' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Novo comunicado' })).toHaveLength(1);
  });

  it('Moderação no celular (390): o Comunicado verde no topo do app e uma linha só na página', async () => {
    janela(false);
    nav.pathname = '/org/g1/moderation';
    vi.mocked(feedApi.list).mockResolvedValue({ pins: [], posts: [] } as never);
    vi.mocked(moderationApi.reports).mockResolvedValue([]);
    vi.mocked(moderationApi.removed).mockResolvedValue([]);
    vi.mocked(moderationApi.bans).mockResolvedValue([]);
    const { app, corpo } = abrir(<OrgModerationPage />);
    await screen.findByRole('link', { name: 'Ver o mural como membro' });
    const mural = within(corpo()).getByRole('link', { name: 'Ver o mural como membro' });
    expect(within(app()).getByRole('button', { name: 'Comunicado' })).toBeInTheDocument();
    const linha = mural.closest('[data-panel-actions]') as HTMLElement;
    expect(linha.className).toMatch(/flex-nowrap/);
    expect(within(linha).getByRole('link', { name: 'Enquete' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Comunicado' })).toHaveLength(1);
  });

  it('Agenda no celular (Pn-M5): um "+" só, o da Agenda de hoje', async () => {
    janela(false);
    nav.pathname = '/org/g1/agenda';
    vi.mocked(communityAgendaAdminApi.manage).mockResolvedValue({
      groupId: 'g1',
      timezone: 'America/Sao_Paulo',
      from: '2026-11-30',
      to: '2027-01-03',
      occurrences: [],
      classes: [],
      events: [],
    } as never);
    const { app } = abrir(<OrgAgendaPage />);
    await screen.findByRole('region', { name: 'Agenda de hoje' });
    expect(within(app()).queryAllByRole('button', { name: /^Nova aula/ })).toHaveLength(0);
    expect(screen.getAllByRole('button', { name: /^Nova aula/ })).toHaveLength(1);
  });

  it('página sem ações na prancha (Pn-02 Para revisar): o topo não ganha botões padrão', async () => {
    nav.pathname = '/org/g1/review';
    const { topo } = abrir(<p>revisar</p>);
    await screen.findByText('revisar');
    expect(within(topo()).queryByRole('button', { name: 'Comunicado' })).toBeNull();
    expect(within(topo()).queryByRole('link', { name: 'Novo plano' })).toBeNull();
  });
});
