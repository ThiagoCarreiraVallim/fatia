'use client';

import { createContext, useContext } from 'react';

/**
 * A ligação entre a folha (`Drawer`) e quem guarda um rascunho dentro dela
 * (`useDiscardGuard`, #543, o #483 do app). Mora fora de `drawer.tsx` para que
 * os testes que trocam a folha por um mock continuem com o hook funcionando
 * (sem folha, ele só não intercepta nada).
 */
export type DrawerGuard = {
  /** Registra (ou tira, com `null`) a pergunta de quem tem rascunho mexido. */
  setGuard: (id: string, ask: (() => void) | null) => void;
  /** Fecha a folha de verdade, sem perguntar (o "Descartar"). */
  discard: () => void;
};

export const DrawerGuardContext = createContext<DrawerGuard | null>(null);

/** A pergunta ativa da folha; `null` quando nada dentro dela tem rascunho. */
export const DrawerAskContext = createContext<(() => void) | null>(null);

export function useDrawerGuard(): DrawerGuard | null {
  return useContext(DrawerGuardContext);
}

/** Arrasto mínimo, em px, para contar como "fechar a folha". */
const SWIPE = 64;

/**
 * Com rascunho, a folha não arrasta (o vaul fica `dismissible={false}`), mas o
 * gesto de fechar ainda precisa perguntar, como no app: arrastou o bastante na
 * direção de fechar, mais do que para o lado.
 */
export function isDismissSwipe(
  start: { x: number; y: number },
  end: { x: number; y: number },
  direction: string,
): boolean {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (direction === 'right') return dx >= SWIPE && dx > Math.abs(dy);
  return dy >= SWIPE && dy > Math.abs(dx);
}
