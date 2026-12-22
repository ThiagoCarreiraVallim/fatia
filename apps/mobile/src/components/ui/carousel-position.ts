/** A última página pode parar antes de um passo inteiro, quando o próximo cartão já aparecia. */
export function carouselIndex(offset: number, interval: number, maxOffset: number, count: number) {
  if (count < 2 || maxOffset <= 0 || interval <= 0 || offset <= 0) return 0;
  if (offset >= maxOffset - 1) return count - 1;
  return Math.min(count - 1, Math.round(offset / interval));
}
