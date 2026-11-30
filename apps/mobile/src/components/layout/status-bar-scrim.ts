/**
 * Altura da faixa com fundo atrás da barra de status (#501).
 *
 * As abas não têm `TopBar`: sem esta faixa, o conteúdo rolado (títulos de seção, cards) passa
 * por baixo do relógio. Com a `TopBar`, ela mesma tem fundo e área segura.
 */
export function statusBarScrimHeight(opts: { safeTop: number; hasTopBar: boolean }): number {
  return opts.hasTopBar ? 0 : opts.safeTop;
}
