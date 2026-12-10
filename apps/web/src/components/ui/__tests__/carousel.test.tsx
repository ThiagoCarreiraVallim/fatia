import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Carousel, CarouselContent, CarouselItem } from '../carousel';

/**
 * O carrossel que vai até a borda (#542, o #477 do app) e o arrasto do mouse
 * que não seleciona o texto da página.
 */
// O Embla mede a tela: o jsdom não tem matchMedia nem os observers.
beforeAll(() => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

describe('Carousel', () => {
  it('com bleed, sai do padding do pai e o devolve por dentro', () => {
    render(
      <Carousel bleed={20} aria-label="Cards">
        <CarouselContent data-testid="trilho">
          <CarouselItem>um</CarouselItem>
        </CarouselContent>
      </Carousel>,
    );
    const root = screen.getByRole('region', { name: 'Cards' });
    expect(root.style.marginInline).toBe('-20px');
    expect(screen.getByTestId('trilho').style.paddingInline).toBe('20px');
  });

  it('sem bleed, nada muda', () => {
    render(
      <Carousel aria-label="Cards">
        <CarouselContent data-testid="trilho">
          <CarouselItem>um</CarouselItem>
        </CarouselContent>
      </Carousel>,
    );
    expect(screen.getByRole('region', { name: 'Cards' }).style.marginInline).toBe('');
    expect(screen.getByTestId('trilho').style.paddingInline).toBe('');
  });

  it('arrastar com o mouse não seleciona o texto dos cards', () => {
    render(
      <Carousel aria-label="Cards">
        <CarouselContent>
          <CarouselItem>um</CarouselItem>
        </CarouselContent>
      </Carousel>,
    );
    expect(screen.getByRole('region', { name: 'Cards' })).toHaveClass('select-none');
  });
});
