import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { DayNutrient } from '@fatia/api-client';
import { DayNutrientsCard } from '../day-nutrients-card';
import { NutritionWeekStrip } from '../week-strip';

/**
 * As faixas horizontais da Nutrição na web, iguais às do app (#543):
 * o chip escolhido vai para o meio (#478), as faixas vão até a borda sem barra
 * de rolagem (#477) e a semana arrasta acompanhando o dedo (#479).
 */

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return { ...actual, nutritionApi: { history: vi.fn().mockResolvedValue({ series: [] }) } };
});

const n = (key: string, label: string): DayNutrient => ({
  key,
  label,
  unit: 'g',
  value: 10,
  min: null,
  max: null,
  status: 'none',
});

const nutrients = [
  n('kcal', 'Calorias'),
  n('protein_g', 'Proteína'),
  n('carbs_g', 'Carboidratos'),
  n('fat_g', 'Gorduras'),
  n('fiber_g', 'Fibra'),
  n('sodium_mg', 'Sódio'),
];

/** O jsdom não faz layout: as medidas da faixa e do chip vêm daqui. */
function measure(el: HTMLElement, sizes: Record<string, number>) {
  for (const [key, value] of Object.entries(sizes)) {
    Object.defineProperty(el, key, { configurable: true, value });
  }
}

describe('filtro de nutrientes (#478, #477)', () => {
  it('o chip escolhido rola para o meio da faixa', () => {
    const { rerender } = render(
      <DayNutrientsCard nutrients={nutrients} selected={null} onSelect={vi.fn()} />,
    );
    const row = screen.getByLabelText('Nutriente');
    const scrollTo = vi.fn();
    row.scrollTo = scrollTo;
    measure(row, { clientWidth: 360, scrollWidth: 1000 });
    measure(screen.getByRole('button', { name: 'Sódio' }), { offsetLeft: 400, offsetWidth: 80 });

    // Tocar no Sódio lá embaixo do cartão escolhe um chip que estava fora da tela.
    rerender(<DayNutrientsCard nutrients={nutrients} selected="sodium_mg" onSelect={vi.fn()} />);
    // O centro do chip (440) vai para o meio da faixa (180).
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 260, behavior: 'smooth' });
  });

  it('a faixa sai do padding da tela e não mostra barra de rolagem', () => {
    render(<DayNutrientsCard nutrients={nutrients} selected={null} onSelect={vi.fn()} />);
    const row = screen.getByLabelText('Nutriente');
    expect(row).toHaveClass('-mx-5', 'px-5', '[scrollbar-width:none]');
  });
});

describe('faixa de dias da Nutrição (#479)', () => {
  function renderStrip(onChange = vi.fn()) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <NutritionWeekStrip date="2026-11-25" today="2026-11-25" onChange={onChange} />
      </QueryClientProvider>,
    );
    return onChange;
  }

  it('as semanas vizinhas já estão ao lado, para a faixa acompanhar o dedo', () => {
    renderStrip();
    const weeks = screen.getAllByRole('tablist', { name: 'Dias', hidden: true });
    expect(weeks.length).toBeGreaterThanOrEqual(3);
    // Só a semana do dia escolhido é alcançável; as vizinhas ficam inertes.
    expect(screen.getAllByRole('tablist', { name: 'Dias' })).toHaveLength(1);
    const shown = screen.getByRole('tablist', { name: 'Dias' });
    expect(within(shown).getByRole('tab', { selected: true })).toBeInTheDocument();
  });

  it('assentar na semana anterior leva o dia escolhido junto (quarta para quarta)', async () => {
    vi.useFakeTimers();
    try {
      const onChange = renderStrip();
      const pager = screen.getByRole('group', { name: 'Semanas' });
      measure(pager, { clientWidth: 390 });
      const current = Math.round(pager.scrollLeft / 390);
      // A página assentada fica numa conta inteira de larguras.
      pager.scrollLeft = (Number.isFinite(current) && current > 0 ? current : 156) * 390 - 390;
      fireEvent.scroll(pager);
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      expect(onChange).toHaveBeenCalledWith('2026-11-18');
    } finally {
      vi.useRealTimers();
    }
  });

  it('um arrasto curto do mouse já troca de semana, sem precisar de meia faixa', async () => {
    vi.useFakeTimers();
    try {
      const onChange = renderStrip();
      const pager = screen.getByRole('group', { name: 'Semanas' });
      measure(pager, { clientWidth: 390 });
      pager.scrollLeft = 156 * 390;
      const scrollTo = vi.fn(({ left }: { left: number }) => {
        pager.scrollLeft = left;
      });
      Object.defineProperty(pager, 'scrollTo', { configurable: true, value: scrollTo });
      const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
      fireEvent.pointerDown(pager, { ...mouse, clientX: 100 });
      fireEvent.pointerMove(pager, { ...mouse, clientX: 160 });
      fireEvent.pointerMove(pager, { ...mouse, clientX: 200 });
      fireEvent.pointerUp(pager, { ...mouse, clientX: 200 });
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 155 * 390 }));
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      expect(onChange).toHaveBeenCalledWith('2026-11-18');
    } finally {
      vi.useRealTimers();
    }
  });
});
