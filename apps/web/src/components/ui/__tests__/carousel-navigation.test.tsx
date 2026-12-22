import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Carousel, CarouselContent, CarouselItem } from '../carousel';

const api = vi.hoisted(() => ({
  canScrollPrev: () => false,
  canScrollNext: () => true,
  selectedScrollSnap: () => 0,
  scrollSnapList: () => [0, 1],
  scrollPrev: vi.fn(),
  scrollNext: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
}));
vi.mock('embla-carousel-react', () => ({ default: () => [undefined, api] }));

it('oferece navegação por botão sem deslocamento animado quando a pessoa reduz movimento', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true })),
  );
  try {
    const { unmount } = render(
      <Carousel navigation aria-label="Treinos">
        <CarouselContent>
          <CarouselItem>um</CarouselItem>
          <CarouselItem>dois</CarouselItem>
        </CarouselContent>
      </Carousel>,
    );
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Próximo' }));
    expect(api.scrollNext).toHaveBeenCalledExactlyOnceWith(true);
    unmount();
    expect(api.off).toHaveBeenCalledWith('reInit', expect.any(Function));
    expect(api.off).toHaveBeenCalledWith('select', expect.any(Function));
  } finally {
    vi.unstubAllGlobals();
  }
});
