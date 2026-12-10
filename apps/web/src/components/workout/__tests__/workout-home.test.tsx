import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { TrainingWeek } from '@fatia/api-client';
import { WorkoutHome } from '../workout-home';

/**
 * O início da aba Treino (#542, o #477/#479/#480 do app): a faixa da semana
 * arrasta de semana em semana (e tem setas na web), os carrosséis vão até a
 * borda e o "+" abre direto o Novo plano.
 */

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/dias', async () => {
  const actual = await vi.importActual<typeof import('@/lib/dias')>('@/lib/dias');
  return { ...actual, hojeIso: () => '2026-12-09' };
});
// O Embla mede a tela, que o jsdom não tem: o carrossel só mostra o `bleed`.
vi.mock('@/components/ui/carousel', () => {
  const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Carousel: ({ bleed, children }: { bleed?: number; children?: ReactNode }) => (
      <div data-testid="carrossel" data-bleed={bleed ?? 0}>
        {children}
      </div>
    ),
    CarouselContent: Pass,
    CarouselItem: Pass,
  };
});
vi.mock('../muscle-diagram', () => ({ MuscleDiagram: () => null }));
vi.mock('../received-offer-notice', () => ({ ReceivedOfferNotice: () => null }));
vi.mock('../block-timeline', () => ({ BlockTimeline: () => null }));
vi.mock('../plan-preview-sheet', () => ({ PlanPreviewSheet: () => null }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    workoutApi: {
      ...actual.workoutApi,
      getWeeklyMuscleSummary: vi.fn(),
      getTrainingWeek: vi.fn(),
      getLastSession: vi.fn(),
      listPlans: vi.fn(),
      getActiveBlock: vi.fn(),
    },
  };
});

import { workoutApi } from '@fatia/api-client';

const week = (monday: string, trainedOn: string[], today = ''): TrainingWeek => ({
  start: monday,
  days: Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(`${monday}T12:00:00Z`) + i * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return { date, trained: trainedOn.includes(date), active: false, today: date === today };
  }),
  done: trainedOn.length,
  target: null,
});

function renderHome() {
  vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
    from: '2026-12-07',
    target: 12,
    sets: [{ group: 'peito', sets: 3 }],
    rested: [],
    suggestedPlan: null,
    week: week('2026-12-07', ['2026-12-08'], '2026-12-09'),
  });
  vi.mocked(workoutApi.getLastSession).mockResolvedValue(null);
  vi.mocked(workoutApi.listPlans).mockResolvedValue([
    { id: 'p1', name: 'Push', kind: 'STRENGTH', exercises: [] } as never,
  ]);
  vi.mocked(workoutApi.getActiveBlock).mockResolvedValue(null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WorkoutHome />
    </QueryClientProvider>,
  );
}

describe('início do Treino (#542)', () => {
  afterEach(() => vi.clearAllMocks());

  it('o "+" do topo e o card "Novo plano" abrem o Novo plano direto', async () => {
    renderHome();
    await screen.findByText('Push');
    const links = screen.getAllByRole('link', { name: 'Novo plano' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/workout/plans/new');
  });

  it('os carrosséis vão até a borda da tela', async () => {
    renderHome();
    await screen.findByText('Push');
    await waitFor(() => expect(screen.getAllByTestId('carrossel')).toHaveLength(3));
    for (const c of screen.getAllByTestId('carrossel'))
      expect(c).toHaveAttribute('data-bleed', '20');
  });

  it('a faixa vai para a semana seguinte e a anterior, com os treinos de cada uma', async () => {
    vi.mocked(workoutApi.getTrainingWeek).mockImplementation(async (date: string) =>
      date === '2026-11-30' ? week('2026-11-30', ['2026-12-01', '2026-12-03']) : week(date, []),
    );
    const user = userEvent.setup();
    renderHome();
    const faixa = await screen.findByRole('region', { name: 'Semana' });
    expect(within(faixa).getByText('1 treino')).toBeInTheDocument();
    expect(within(faixa).getByLabelText('Dia 8, treinou')).toBeInTheDocument();
    // A semana atual vem do resumo dos músculos, sem ir ao servidor.
    expect(workoutApi.getTrainingWeek).not.toHaveBeenCalledWith('2026-12-07');

    await user.click(within(faixa).getByRole('button', { name: 'Semana anterior' }));
    expect(await within(faixa).findByText('2 treinos')).toBeInTheDocument();
    expect(workoutApi.getTrainingWeek).toHaveBeenCalledWith('2026-11-30');
    expect(within(faixa).getByLabelText('Dia 3, treinou')).toBeInTheDocument();

    await user.click(within(faixa).getByRole('button', { name: 'Próxima semana' }));
    await user.click(within(faixa).getByRole('button', { name: 'Próxima semana' }));
    expect(await within(faixa).findByText('nenhum treino ainda')).toBeInTheDocument();
    expect(workoutApi.getTrainingWeek).toHaveBeenCalledWith('2026-12-14');
  });
});
