'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

type Visit = { screen: string; value: unknown };
const Visits = createContext<Map<string, Visit> | null>(null);

/** A memória termina ao sair do painel ou trocar de vínculo. */
export function PanelVisitProvider({ children }: { children: ReactNode }) {
  const [visits] = useState(() => new Map<string, Visit>());
  return <Visits.Provider value={visits}>{children}</Visits.Provider>;
}

/**
 * Um identificador na entrada atual distingue Voltar de uma visita nova.
 * Nomes, filtros e abas ficam só na memória do painel. A seleção para ações
 * em massa nunca faz parte do que se restaura.
 */
export function usePanelVisit<T>(screen: string, initial: T) {
  const visits = useContext(Visits);
  const [value, setValue] = useState<T>(() => {
    const saved = typeof window !== 'undefined' && visits?.get(history.state?.panelVisit);
    return saved && saved.screen === screen ? (saved.value as T) : initial;
  });

  function update(next: T) {
    setValue(next);
    if (!visits) return;
    try {
      let key: string = history.state?.panelVisit;
      if (!key || visits.get(key)?.screen !== screen) {
        key = crypto.randomUUID();
        history.replaceState({ ...history.state, panelVisit: key }, '');
      }
      visits.set(key, { screen, value: next });
      // Mesmo limite das origens guardadas em usePageReturn.
      if (visits.size > 20) visits.delete(visits.keys().next().value!);
    } catch {
      // Se o navegador recusar o histórico, a interação local continua válida.
    }
  }

  return [value, update] as const;
}
