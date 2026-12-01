import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ staff: vi.fn(), setPublicProfile: vi.fn() }));
vi.mock('@fatia/api-client', () => ({ communityPageApi: api }));

import { CommunityStaffBand } from '../community-staff-band';

function renderBand() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CommunityStaffBand
        slug="academia-demo"
        userId="u1"
        shareTitle="Academia Demo no Fatia"
        shareLine="124 membros · fat.ia.br/academia-demo"
        coverUrl={null}
      />
    </QueryClientProvider>,
  );
}

const STAFF = {
  groupId: 'g1',
  visits30d: 312,
  joins30d: 18,
  checklist: [
    { key: 'cover', done: true },
    { key: 'description', done: true },
    { key: 'public', done: true },
    { key: 'entry', done: false },
    { key: 'content', done: true },
  ],
  publicProfile: false,
  canEdit: true,
};

describe('faixa "Só a equipe vê" (#416)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('quem não é da equipe (404) não vê nada', async () => {
    api.staff.mockRejectedValue(new Error('404'));
    const { container } = renderBand();
    await waitFor(() => expect(api.staff).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('a equipe vê visitas, entradas, origens e o checklist; Esconder fica guardado', async () => {
    api.staff.mockResolvedValue(STAFF);
    renderBand();
    expect(await screen.findByText('Só a equipe vê esta faixa')).toBeInTheDocument();
    expect(screen.getByText('312')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('Pronta para publicar · 4/5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver origens' })).toHaveAttribute(
      'href',
      '/org/g1/origins',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Esconder' }));
    expect(screen.queryByText('Só a equipe vê esta faixa')).toBeNull();
    expect(window.localStorage.getItem('fatia:community-band:u1:academia-demo')).toBe('1');
  });

  it('"Mostrar meu nome" grava o consentimento da própria pessoa', async () => {
    api.staff.mockResolvedValue(STAFF);
    api.setPublicProfile.mockResolvedValue({ publicProfile: true });
    renderBand();
    fireEvent.click(await screen.findByRole('checkbox'));
    await waitFor(() => expect(api.setPublicProfile).toHaveBeenCalledWith('g1', true));
  });
});
