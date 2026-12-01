/**
 * Altura da faixa com fundo atrás da barra de status (#501).
 *
 * As abas não têm `TopBar`: sem esta faixa, o conteúdo rolado (títulos de seção, cards) passa
 * por baixo do relógio. Com a `TopBar`, ela mesma tem fundo e área segura.
 */
export function statusBarScrimHeight(opts: { safeTop: number; hasTopBar: boolean }): number {
  return opts.hasTopBar ? 0 : opts.safeTop;
}

/** Quantos pixels de rolagem a faixa leva para ficar opaca. */
export const STATUS_BAR_SCRIM_FADE_PX = 12;

/**
 * Opacidade da faixa pelo deslocamento do scroll: invisível no topo e ao puxar para atualizar
 * (deslocamento negativo), opaca depois de alguns pixels. No iOS o `progressViewOffset` do
 * `RefreshControl` não existe, e uma faixa opaca no topo esconderia o spinner.
 */
export function statusBarScrimOpacity(scrollY: number): number {
  'worklet';
  if (scrollY <= 0) return 0;
  return Math.min(1, scrollY / STATUS_BAR_SCRIM_FADE_PX);
}
