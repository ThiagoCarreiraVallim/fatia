import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ApiError, type WorkoutPlan } from '@fatia/api-client';
import { PlanPreviewSheet } from '../plan-preview-sheet';

/**
 * A prévia do treino antes de começar (#542, o #484 do app): exercícios com
 * séries e repetições, músculos, equipamento, duração estimada, o "como fazer"
 * de cada um e o "Começar".
 */

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('../muscle-diagram', () => ({
  MuscleDiagram: ({ primaryMuscles }: { primaryMuscles: string[] }) => (
    <div role="img" aria-label={`Músculos: ${primaryMuscles.join(', ')}`} />
  ),
}));
vi.mock('../exercise-detail-drawer', () => ({
  ExerciseDetailDrawer: ({
    open,
    exercise,
  }: {
    open: boolean;
    exercise: { name: string } | null;
  }) => (open && exercise ? <p>Como fazer: {exercise.name}</p> : null),
}));
vi.mock('@/components/ui/drawer', () => {
  const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Drawer: ({ open, children }: { open: boolean; children: ReactNode }) =>
      open ? <div role="dialog">{children}</div> : null,
    DrawerContent: Pass,
    DrawerHeader: Pass,
    DrawerFooter: Pass,
    DrawerTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
    DrawerDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  };
});
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    workoutApi: {
      ...actual.workoutApi,
      getPlan: vi.fn(),
      getExercise: vi.fn(),
      startSession: vi.fn(),
    },
  };
});

import { workoutApi } from '@fatia/api-client';

const line = (
  order: number,
  name: string,
  extra: Record<string, unknown>,
  sets = 3,
  reps = '8-12',
) => ({
  id: `pe${order}`,
  planId: 'push',
  exerciseId: order,
  order,
  targetSets: sets,
  targetReps: reps,
  sets: [],
  exercise: {
    id: order,
    name,
    muscleGroup: 'peito',
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: null,
    ...extra,
  },
});

const PLAN = {
  id: 'push',
  userId: 'u',
  name: 'Push',
  exercises: [
    line(1, 'Supino reto', { primaryMuscles: ['chest'], equipment: 'barra' }),
    line(2, 'Tríceps corda', {
      muscleGroup: 'braço',
      primaryMuscles: ['triceps'],
      equipment: 'polia',
    }),
  ],
} as unknown as WorkoutPlan;

function renderSheet(planId: string | null = 'push') {
  const onOpenChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PlanPreviewSheet planId={planId} onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  );
  return { onOpenChange };
}

describe('prévia do plano (#542)', () => {
  afterEach(() => vi.clearAllMocks());

  it('mostra o treino antes de começar: exercícios, músculos, equipamento e duração', async () => {
    vi.mocked(workoutApi.getPlan).mockResolvedValue(PLAN);
    renderSheet();
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByRole('heading', { name: 'Push' })).toBeInTheDocument();
    expect(within(sheet).getByText(/^2 exercícios · 6 séries · ~\d+ min$/)).toBeInTheDocument();
    expect(
      within(sheet).getByRole('img', { name: 'Músculos: chest, triceps' }),
    ).toBeInTheDocument();
    expect(within(sheet).getByText('Barra, Polia')).toBeInTheDocument();
    expect(
      within(sheet).getByRole('button', { name: 'Supino reto, 3 × 8–12. Ver como fazer' }),
    ).toBeInTheDocument();
    expect(workoutApi.startSession).not.toHaveBeenCalled();
  });

  it('o "Começar" abre a sessão do plano e leva ao treino', async () => {
    vi.mocked(workoutApi.getPlan).mockResolvedValue(PLAN);
    vi.mocked(workoutApi.startSession).mockResolvedValue({ id: 's1' } as never);
    const user = userEvent.setup();
    const { onOpenChange } = renderSheet();
    await user.click(await screen.findByRole('button', { name: 'Começar' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(vi.mocked(workoutApi.startSession).mock.calls[0]![0]).toMatchObject({ planId: 'push' });
    expect(push).toHaveBeenCalledWith('/workout');
  });

  it('erro ao começar fica na folha, com a mensagem', async () => {
    vi.mocked(workoutApi.getPlan).mockResolvedValue(PLAN);
    vi.mocked(workoutApi.startSession).mockRejectedValue(new ApiError('falhou', 500));
    const user = userEvent.setup();
    const { onOpenChange } = renderSheet();
    await user.click(await screen.findByRole('button', { name: 'Começar' }));
    expect(await screen.findByText('Não foi possível começar o treino.')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('tocar no exercício abre o "Como fazer" dele', async () => {
    vi.mocked(workoutApi.getPlan).mockResolvedValue(PLAN);
    vi.mocked(workoutApi.getExercise).mockResolvedValue({ id: 2, name: 'Tríceps corda' } as never);
    const user = userEvent.setup();
    renderSheet();
    await user.click(
      await screen.findByRole('button', { name: /^Tríceps corda, .*Ver como fazer$/ }),
    );
    expect(await screen.findByText('Como fazer: Tríceps corda')).toBeInTheDocument();
  });

  it('plano sem exercício não começa', async () => {
    vi.mocked(workoutApi.getPlan).mockResolvedValue({ ...PLAN, exercises: [] });
    renderSheet();
    expect(
      await screen.findByText(
        'Este plano ainda não tem exercícios. Adicione pelo menos um para começar.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Começar' })).toBeDisabled();
  });
});
