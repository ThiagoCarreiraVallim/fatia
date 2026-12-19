import { describe, expect, it } from 'vitest';
import { carouselIndex } from '../carousel-position';

describe('posição do carrossel', () => {
  it('usa a página mais próxima e reconhece a última mesmo sem um passo inteiro', () => {
    expect(carouselIndex(130, 260, 585, 4)).toBe(1);
    expect(carouselIndex(450, 260, 585, 4)).toBe(2);
    expect(carouselIndex(584.6, 260, 585, 4)).toBe(3);
  });
  it('ignora o rebote, a lista vazia e o conteúdo que cabe inteiro', () => {
    expect(carouselIndex(-180, 260, 585, 4)).toBe(0);
    expect(carouselIndex(900, 260, 585, 4)).toBe(3);
    expect(carouselIndex(0, 260, 0, 4)).toBe(0);
    expect(carouselIndex(0, 260, 0, 0)).toBe(0);
  });
});
