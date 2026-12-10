import type React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkoutCardsCarousel } from '../cards/workout-cards';

/** O carrossel da aba Treino (prancha `Al-T-Cards-treino`). */

vi.mock('../muscle-diagram', () => ({
  MuscleDiagram: ({
    primaryMuscles,
    colors,
    label,
  }: {
    primaryMuscles: string[];
    colors?: Record<string, string>;
    label?: string;
  }) => (
    <div role="img" aria-label={label ?? primaryMuscles.join(',')} data-testid="diagrama">
      {Object.entries(colors ?? {})
        .map(([m, c]) => `${m}=${c}`)
        .join(';')}
    </div>
  ),
}));

// A prévia do treino (#542) tem testes próprios; aqui só importa quem a abre.
vi.mock('../plan-preview-sheet', () => ({
  PlanPreviewSheet: ({ planId }: { planId: string | null }) =>
    planId ? <p>Prévia de {planId}</p> : null,
}));

// O Embla mede a tela (matchMedia, ResizeObserver), que o jsdom não tem.
vi.mock('@/components/ui/carousel', () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { Carousel: Pass, CarouselContent: Pass, CarouselItem: Pass };
});

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    workoutApi: {
      ...actual.workoutApi,
      getWeeklyMuscleSummary: vi.fn(),
      getLastSession: vi.fn(),
      startSession: vi.fn(),
    },
  };
});

import { workoutApi } from '@fatia/api-client';

function renderCards() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WorkoutCardsCarousel />
    </QueryClientProvider>,
  );
}

describe('cards da aba Treino', () => {
  afterEach(() => vi.clearAllMocks());

  it('descansados, último treino sem humor e barras com a meta 12', async () => {
    vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
      from: '2026-11-08',
      target: 12,
      sets: [
        { group: 'peito', sets: 6 },
        { group: 'costas', sets: 0 },
      ],
      rested: [
        { group: 'costas', daysSince: 4 },
        { group: 'braço', daysSince: 3 },
      ],
      suggestedPlan: { id: 'pull', name: 'Pull', groups: ['costas', 'braço'] },
    });
    vi.mocked(workoutApi.getLastSession).mockResolvedValue({
      id: 's1',
      userId: 'u',
      planId: 'legs',
      plan: { id: 'legs', name: 'Legs' },
      startedAt: '2026-11-13T10:00:00Z',
      completedAt: '2026-11-13T10:53:00Z',
      notes: null,
      sets: [],
    });

    renderCards();

    const descansados = await screen.findByRole('region', { name: 'Seus músculos hoje' });
    expect(within(descansados).getByText('Costas e braços descansados')).toBeVisible();
    // O corpo é o diagrama anatômico completo (nunca a silhueta simplificada),
    // pintado pelo descanso de cada grupo, com os dias por extenso para quem não vê.
    const corpo = within(descansados).getByRole('img', {
      name: /Costas · há 4 dias, Braços · há 3 dias/,
    });
    expect(corpo).toHaveAttribute('data-testid', 'diagrama');
    expect(corpo.textContent).toContain('lats=hsl(var(--primary))');
    expect(corpo.textContent).toContain('chest=hsl(var(--foreground) / 0.18)');
    const legenda = within(descansados).getByRole('list', { name: 'Legenda' });
    expect(
      within(legenda)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['descansado', 'há 2 dias', 'ontem ou hoje']);
    expect(within(descansados).getByRole('button', { name: 'Pull' })).toBeVisible();
    expect(within(descansados).getByRole('link', { name: 'Outro plano' })).toHaveAttribute(
      'href',
      '/workout/plans',
    );

    const ultimo = screen.getByRole('region', { name: 'Repetir o último treino' });
    expect(within(ultimo).getByText('Legs')).toBeVisible();
    expect(within(ultimo).getByText(/^53 min · 0 séries · 0(,0)? t$/)).toBeVisible();
    // Sem sensação marcada, nada de humor.
    expect(within(ultimo).queryByText(/Puxado/)).toBeNull();

    const semana = screen.getByRole('region', { name: 'Séries por músculo na semana' });
    expect(within(semana).getByText('meta 12')).toBeVisible();
  });

  it('o último treino mostra a sensação marcada no fim (#377)', async () => {
    vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
      from: '2026-11-08',
      target: 12,
      sets: [],
      rested: [],
      suggestedPlan: null,
    });
    vi.mocked(workoutApi.getLastSession).mockResolvedValue({
      id: 's1',
      userId: 'u',
      planId: null,
      startedAt: '2026-11-13T10:00:00Z',
      completedAt: '2026-11-13T10:53:00Z',
      notes: null,
      feeling: 3,
      sets: [],
    });
    renderCards();
    const ultimo = await screen.findByRole('region', { name: 'Repetir o último treino' });
    expect(within(ultimo).getByText('Puxado')).toBeVisible();
    expect(within(ultimo).getByText('😐')).toBeVisible();
  });

  it('sem treino nenhum, o "Repetir o último" não aparece', async () => {
    vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
      from: '2026-11-08',
      target: 12,
      sets: [],
      rested: [],
      suggestedPlan: null,
    });
    vi.mocked(workoutApi.getLastSession).mockResolvedValue(null);
    renderCards();
    await screen.findByRole('region', { name: 'Seus músculos hoje' });
    expect(screen.queryByRole('region', { name: 'Repetir o último treino' })).toBeNull();
  });

  // #542 (o #484 do app): os cards não começam direto, mostram o treino antes.
  it('"Pull" e "Repetir" abrem a prévia do plano em vez de começar', async () => {
    vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
      from: '2026-11-08',
      target: 12,
      sets: [],
      rested: [{ group: 'costas', daysSince: 4 }],
      suggestedPlan: { id: 'pull', name: 'Pull', groups: ['costas'] },
    });
    vi.mocked(workoutApi.getLastSession).mockResolvedValue({
      id: 's1',
      userId: 'u',
      planId: 'legs',
      plan: { id: 'legs', name: 'Legs' },
      startedAt: '2026-11-13T10:00:00Z',
      completedAt: '2026-11-13T10:53:00Z',
      notes: null,
      sets: [],
    });
    const user = userEvent.setup();
    renderCards();
    await user.click(await screen.findByRole('button', { name: 'Pull' }));
    expect(screen.getByText('Prévia de pull')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Repetir' }));
    expect(screen.getByText('Prévia de legs')).toBeInTheDocument();
    expect(workoutApi.startSession).not.toHaveBeenCalled();
  });

  // #542 (o #475 do app): o nome do plano no "Último treino" a 22 px, sem
  // quebrar a hierarquia com os outros cards.
  it('o nome do último treino cai para 22 px', async () => {
    vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
      from: '2026-11-08',
      target: 12,
      sets: [],
      rested: [],
      suggestedPlan: null,
    });
    vi.mocked(workoutApi.getLastSession).mockResolvedValue({
      id: 's1',
      userId: 'u',
      planId: 'p',
      plan: { id: 'p', name: 'Treino A — superiores com ênfase em costas' },
      startedAt: '2026-11-13T10:00:00Z',
      completedAt: '2026-11-13T10:53:00Z',
      notes: null,
      sets: [],
    });
    renderCards();
    const nome = await screen.findByText('Treino A — superiores com ênfase em costas');
    expect(nome).toHaveClass('text-[22px]');
    expect(nome).not.toHaveClass('text-[28px]');
  });

  // #542 (o #476 do app): o corpo pintado pela intensidade da semana, com os
  // mais treinados e os esquecidos; os números de cada grupo a um toque.
  it('séries por músculo: a figura pela intensidade e os números num toque', async () => {
    vi.mocked(workoutApi.getWeeklyMuscleSummary).mockResolvedValue({
      from: '2026-11-08',
      target: 12,
      sets: [
        { group: 'peito', sets: 12 },
        { group: 'costas', sets: 4 },
        { group: 'pernas', sets: 0 },
      ],
      rested: [],
      suggestedPlan: null,
    });
    vi.mocked(workoutApi.getLastSession).mockResolvedValue(null);
    const user = userEvent.setup();
    renderCards();
    const semana = await screen.findByRole('region', { name: 'Séries por músculo na semana' });
    const corpo = within(semana).getByRole('img', {
      name: 'Mais treinados: Peito, 12 séries; Costas, 4 séries. Pernas sem série.',
    });
    expect(corpo).toHaveAttribute('data-testid', 'diagrama');
    expect(corpo.textContent).toContain('chest=hsl(var(--primary))');
    expect(corpo.textContent).toContain('lats=hsl(var(--primary) / 0.35)');
    expect(within(semana).queryByRole('meter')).toBeNull();

    await user.click(within(semana).getByRole('button', { name: 'Ver os números de cada grupo' }));
    expect(within(semana).getByRole('meter', { name: 'Peito: 12 de 12 séries' })).toBeVisible();
    expect(within(semana).getByRole('button', { name: 'Ver a figura' })).toBeInTheDocument();
  });
});
