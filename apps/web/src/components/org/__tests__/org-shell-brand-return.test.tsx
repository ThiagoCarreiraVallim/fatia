import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grupo } from '@/app/(org)/org/[groupId]/__tests__/helpers';

const nav = vi.hoisted(() => ({ pathname: '/org/g1', push: vi.fn(), replace: vi.fn() }));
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

import {
  announcementsApi,
  groupsApi,
  panelApi,
  setupApi,
  usersApi,
  type CommunitySetup,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { OrgShell } from '../org-shell';

const guia = (p: Partial<CommunitySetup> = {}): CommunitySetup => ({
  kind: 'GYM',
  items: [],
  done: 2,
  total: 9,
  complete: false,
  visible: true,
  brandPending: false,
  webUrl: 'http://localhost:3030/org/g1',
  ...p,
});

/**
 * Fluxo: o painel mandou para a Marca (cache do guia com
 * brandPending: true); a dona salva a cor, a Marca invalida `['community']`
 * (o guia está inativo, então só fica "stale") e volta ao painel. O painel não
 * pode mandar de novo para a Marca com o dado velho do cache.
 */
describe('painel: volta da Marca com o guia velho no cache (#372)', () => {
  beforeEach(() => {
    vi.mocked(panelApi.counts).mockResolvedValue({
      pendingRequests: 0,
      pendingInvites: 0,
      openReports: 0,
      challengeReview: 0,
    });
    vi.mocked(usersApi.me).mockResolvedValue({ id: 'u1', name: 'Bruno', email: 'b@x' } as never);
    vi.mocked(announcementsApi.settings).mockResolvedValue({
      pushWeeklyLimit: 3,
      pushUsedThisWeek: 0,
      emailAvailable: false,
    });
    vi.mocked(groupsApi.get).mockResolvedValue(grupo());
    // O servidor já tem a marca salva.
    vi.mocked(setupApi.get).mockResolvedValue(guia({ brandPending: false }));
  });
  afterEach(() => vi.clearAllMocks());

  it('não volta para /community/new/:id depois de salvar a marca', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(orgKeys.setup('g1'), guia({ brandPending: true }));
    await client.invalidateQueries({ queryKey: ['community'] });
    render(
      <QueryClientProvider client={client}>
        <OrgShell>
          <p>painel</p>
        </OrgShell>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('painel')).toBeInTheDocument();
    await vi.waitFor(() => expect(setupApi.get).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect(client.getQueryData<CommunitySetup>(orgKeys.setup('g1'))?.brandPending).toBe(false),
    );
    expect(nav.replace).not.toHaveBeenCalledWith('/community/new/g1');
  });
});
