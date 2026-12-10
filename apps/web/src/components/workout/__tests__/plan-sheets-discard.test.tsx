import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import type { Exercise, WorkoutPlanExercise } from '@fatia/api-client';
import { PlanExerciseSheet } from '../plan-exercise-sheet';
import { AddExerciseDrawer } from '../add-exercise-drawer';

/**
 * #542 (o #483 do app): fechar a folha do plano com mudança não salva pergunta
 * "Descartar alterações?" antes. Com a folha de verdade (o vaul), não um mock.
 */

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    workoutApi: { ...actual.workoutApi, searchExercises: vi.fn(), addPlanExercises: vi.fn() },
    groupsApi: { ...actual.groupsApi, mine: vi.fn().mockResolvedValue([]) },
  };
});

import { workoutApi } from '@fatia/api-client';

afterEach(() => vi.clearAllMocks());

function withClient(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const planItem = {
  id: 'pe1',
  planId: 'p',
  exerciseId: 1,
  order: 1,
  targetSets: 3,
  targetReps: '12-15',
  repUnit: 'REPS',
  loadMode: 'WEIGHT',
  startLoadKg: 8,
  restSeconds: 60,
  technique: 'NORMAL',
  biSetWithNext: false,
  notes: null,
  cardioTarget: null,
  cardioDurationSeconds: null,
  cardioDistanceMeters: null,
  cardioIntensity: null,
  sets: [],
  exercise: { id: 1, name: 'Elevação lateral', muscleGroup: 'ombro', equipment: 'halteres' },
} as unknown as WorkoutPlanExercise;

function renderSheet() {
  const onOpenChange = vi.fn();
  render(
    <PlanExerciseSheet
      item={planItem}
      open
      onOpenChange={onOpenChange}
      loadUnit="KG"
      birthDate={null}
      onSave={vi.fn()}
      onRemove={vi.fn()}
    />,
  );
  return { onOpenChange, dialog: () => screen.getByRole('dialog', { name: 'Elevação lateral' }) };
}

describe('Configurar exercício — descartar (#542)', () => {
  it('sem mudança, o Esc fecha sem perguntar', () => {
    const { onOpenChange, dialog } = renderSheet();
    fireEvent.keyDown(dialog(), { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText('Descartar alterações?')).not.toBeInTheDocument();
  });

  it('com mudança, o Esc pergunta antes de descartar', async () => {
    const user = userEvent.setup();
    const { onOpenChange, dialog } = renderSheet();
    const sets = screen.getByRole('textbox', { name: 'Séries' });
    await user.clear(sets);
    await user.type(sets, '5');

    fireEvent.keyDown(dialog(), { key: 'Escape' });
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

const ex = (id: number, name: string): Exercise =>
  ({
    id,
    name,
    muscleGroup: 'peito',
    source: 'SEED',
    createdByUserId: null,
    primaryMuscles: ['chest'],
    secondaryMuscles: [],
    equipment: 'barra',
    instructions: [],
  }) as unknown as Exercise;

describe('Adicionar exercícios — descartar (#542)', () => {
  it('com exercício marcado, o "Fechar" pergunta antes de perder a seleção', async () => {
    vi.mocked(workoutApi.searchExercises).mockResolvedValue([ex(1, 'Supino reto')]);
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    withClient(
      <AddExerciseDrawer
        open
        onOpenChange={onOpenChange}
        planId="p"
        planName="Push"
        existingExerciseIds={new Set()}
        initialTab="todos"
      />,
    );
    await user.click(await screen.findByRole('checkbox', { name: 'Supino reto' }));
    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(
      screen.getByText('Os exercícios marcados ainda não entraram no plano.'),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
