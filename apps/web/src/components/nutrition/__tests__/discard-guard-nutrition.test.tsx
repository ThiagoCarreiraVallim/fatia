import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import type { Food, MealItem, PlanFood, PlanItem } from '@fatia/api-client';
import { EditMealItemDrawer } from '../edit-meal-item-drawer';
import { CustomFoodDrawer } from '../custom-food-drawer';
import { PlanSwapDrawer } from '../plan-swap-drawer';
import { FoodSearchDrawer } from '../food-search-drawer';

/**
 * "Descartar alterações?" nos editores de refeição e do plano alimentar da web
 * (#543, o #483 do app). Aqui a folha é a de verdade (vaul): o Esc é o mesmo
 * caminho do toque fora e do arrasto, que o `DrawerContent` intercepta.
 */

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    nutritionApi: {
      portions: vi.fn(),
      updateItem: vi.fn(),
      createPortion: vi.fn(),
      deleteItem: vi.fn(),
      nutrientTargets: vi.fn(),
      createCustomFood: vi.fn(),
      updateCustomFood: vi.fn(),
      deleteCustomFood: vi.fn(),
      searchFoods: vi.fn(),
      myFoods: vi.fn(),
      customFoods: vi.fn(),
      mealTemplates: vi.fn(),
      photoRecognitionStatus: vi.fn(),
      addItem: vi.fn(),
      createMeal: vi.fn(),
    },
  };
});

import { nutritionApi } from '@fatia/api-client';

const ASK = 'Descartar alterações?';

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

/** O Esc na folha aberta: o mesmo `onOpenChange(false)` do toque fora e do arrasto. */
const pressEscape = () => fireEvent.keyDown(screen.getAllByRole('dialog')[0]!, { key: 'Escape' });

beforeEach(() => {
  vi.mocked(nutritionApi.portions).mockResolvedValue([
    { id: 'p1', label: 'colher de sopa', grams: 25, mine: false },
  ]);
  vi.mocked(nutritionApi.nutrientTargets).mockResolvedValue([]);
  vi.mocked(nutritionApi.myFoods).mockResolvedValue({ favorites: [], recent: [] });
  vi.mocked(nutritionApi.customFoods).mockResolvedValue([]);
  vi.mocked(nutritionApi.mealTemplates).mockResolvedValue([]);
  vi.mocked(nutritionApi.searchFoods).mockResolvedValue([]);
  vi.mocked(nutritionApi.photoRecognitionStatus).mockResolvedValue({
    available: false,
    allowed: false,
    reason: 'not_configured',
  } as never);
});

const mealItem: MealItem = {
  id: 'item-1',
  mealId: 'meal-1',
  foodId: 7,
  foodName: 'Arroz, tipo 1, cozido',
  groupId: null,
  grams: 50,
  portionLabel: 'colher de sopa',
  portionQuantity: 2,
  kcal: 64,
  proteinG: 1,
  carbsG: 14,
  fatG: 0,
};

describe('Editar item (Al-N14)', () => {
  it('sem mexer na quantidade, fechar não pergunta', async () => {
    const onClose = vi.fn();
    renderWithQuery(<EditMealItemDrawer item={mealItem} date="2026-05-19" onClose={onClose} />);
    await screen.findByRole('radio', { name: /colher de sopa/ });
    pressEscape();
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText(ASK)).not.toBeInTheDocument();
  });

  it('quantidade mexida e não salva: fechar pergunta, e "Descartar" fecha', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithQuery(<EditMealItemDrawer item={mealItem} date="2026-05-19" onClose={onClose} />);
    await screen.findByRole('radio', { name: /colher de sopa/ });
    await user.click(screen.getByRole('button', { name: 'Mais' }));
    pressEscape();
    expect(await screen.findByText(ASK)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Novo alimento em Meus alimentos (Al-N11)', () => {
  const renderNew = (onOpenChange = vi.fn()) => {
    renderWithQuery(<CustomFoodDrawer open onOpenChange={onOpenChange} food={null} />);
    return onOpenChange;
  };

  it('formulário em branco: Cancelar fecha sem perguntar', async () => {
    const user = userEvent.setup();
    const onOpenChange = renderNew();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText(ASK)).not.toBeInTheDocument();
  });

  it('nome digitado: Cancelar e o Esc perguntam antes de jogar fora', async () => {
    const user = userEvent.setup();
    const onOpenChange = renderNew();
    await user.type(screen.getByLabelText('Nome'), 'Granola da casa');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText(ASK)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByLabelText('Nome')).toHaveValue('Granola da casa');

    pressEscape();
    expect(await screen.findByText(ASK)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('editando um alimento sem mudar nada, fechar não pergunta', async () => {
    const onOpenChange = vi.fn();
    const food = {
      id: 9,
      name: 'Granola da casa',
      source: 'CUSTOM',
      groupId: null,
      kcalPer100g: 400,
      proteinPer100g: 10,
      carbsPer100g: 60,
      fatPer100g: 12,
      createdByUserId: 'u1',
    } as Food;
    renderWithQuery(<CustomFoodDrawer open onOpenChange={onOpenChange} food={food} />);
    pressEscape();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText(ASK)).not.toBeInTheDocument();
  });
});

const planFood = (id: string, foodName: string, kcal: number): PlanFood => ({
  id,
  foodName,
  grams: 50,
  portionLabel: null,
  portionQuantity: null,
  kcal,
  proteinG: 4,
  carbsG: 25,
  fatG: 1,
});

const pao: PlanItem = {
  ...planFood('i-pao', 'Pão integral', 124),
  equivalenceGroup: 'Carboidrato',
  equivalents: [planFood('e-tapioca', 'Tapioca', 136)],
  swap: null,
};

describe('Trocar do plano alimentar (Al-N5b)', () => {
  const renderSwap = (onOpenChange = vi.fn()) => {
    render(
      <PlanSwapDrawer
        item={pao}
        mealName="Café da manhã"
        authorName="Helena Personal"
        pending={false}
        onOpenChange={onOpenChange}
        onSwap={() => undefined}
      />,
    );
    return onOpenChange;
  };

  it('sem escolher outra opção, fechar não pergunta', () => {
    const onOpenChange = renderSwap();
    pressEscape();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('outra opção escolhida e não trocada: fechar pergunta', async () => {
    const user = userEvent.setup();
    const onOpenChange = renderSwap();
    await user.click(screen.getByRole('radio', { name: /Tapioca/ }));
    pressEscape();
    expect(await screen.findByText(ASK)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('Adicionar à refeição (Al-N15)', () => {
  const renderSearch = (onOpenChange = vi.fn()) => {
    renderWithQuery(
      <FoodSearchDrawer open onOpenChange={onOpenChange} date="2026-05-19" mealType="LUNCH" />,
    );
    return onOpenChange;
  };

  it('só buscando, fechar não pergunta', () => {
    const onOpenChange = renderSearch();
    pressEscape();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('item "só desta vez" preenchido e não adicionado: fechar pergunta', async () => {
    const user = userEvent.setup();
    const onOpenChange = renderSearch();
    await user.click(screen.getByRole('button', { name: /só desta vez/i }));
    await user.type(screen.getByLabelText(/Nome/), 'Pastel de feira');
    pressEscape();
    expect(await screen.findByText(ASK)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('alimento escolhido e não adicionado: fechar pergunta', async () => {
    const user = userEvent.setup();
    vi.mocked(nutritionApi.myFoods).mockResolvedValue({
      favorites: [],
      recent: [
        {
          id: 7,
          name: 'Arroz, tipo 1, cozido',
          source: 'TACO',
          groupId: null,
          kcalPer100g: 128,
          proteinPer100g: 2.5,
          carbsPer100g: 28,
          fatPer100g: 0.2,
          createdByUserId: null,
          lastGrams: 100,
          timesEaten: 3,
          favorite: false,
          portions: [{ id: 'p1', label: 'colher de sopa', grams: 25, mine: false }],
        },
      ],
    });
    const onOpenChange = renderSearch();
    await user.click(await screen.findByRole('button', { name: /Arroz, tipo 1, cozido/ }));
    await screen.findByRole('radio', { name: /colher de sopa/ });
    pressEscape();
    expect(await screen.findByText(ASK)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('faixas horizontais da busca (#477)', () => {
  it('"Para qual refeição" vai até a borda da folha e nenhuma faixa mostra barra de rolagem', async () => {
    renderWithQuery(
      <FoodSearchDrawer open onOpenChange={() => undefined} date="2026-05-19" mealType="LUNCH" />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Para qual refeição' })).toHaveClass(
      '-mx-4',
      'px-4',
      '[scrollbar-width:none]',
    );
    expect(await screen.findByRole('tablist', { name: 'Atalhos' })).toHaveClass(
      '[scrollbar-width:none]',
    );
  });
});
