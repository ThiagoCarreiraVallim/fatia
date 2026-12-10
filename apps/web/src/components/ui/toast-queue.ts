/**
 * Um toast por vez (#542, o #471 do app na web).
 *
 * O `sonner` empilha: o toast novo cai por cima do que está na tela e o
 * anterior fica atrás, encolhido, com o "Desfazer" fora de alcance no celular.
 * O app tem uma vaga só: chegando outro, o atual sai (animado) e o novo entra
 * de cima. Aqui é a mesma regra, sobre a lista do `useSonner` (do mais novo
 * para o mais velho): vale o mais novo, os outros são dispensados e saem com a
 * animação de saída do próprio `sonner`.
 */
export function toastsToDismiss<T extends { id: string | number }>(
  toasts: readonly T[],
): Array<T['id']> {
  return toasts.slice(1).map((t) => t.id);
}
