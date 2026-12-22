'use client';

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { TopBarActions } from '@/components/layout/app-top-bar';

/** A área de ações do topo do painel; `null` fora da moldura (`OrgShell`). */
export const PanelActionsContext = createContext<{ slot: HTMLDivElement | null } | null>(null);

/**
 * As ações da página na barra do topo (#536). A barra do topo é contextual
 * (Pn-*): cada página põe ali os botões dela, e só a Visão geral tem os
 * "Comunicado" e "Novo plano" (`OverviewActions`, na `OrgShell`).
 *
 * - Computador (md+): por portal, na área de ações do `<header>` do painel.
 * - Celular: sem a barra do computador. `mobile` (o botão-ícone verde das
 *   pranchas Pn-M*) vai para o topo do app, e `mobileRow` (as ações que não
 *   cabem no topo do app) fica numa linha só na página; sem `mobile`, as
 *   ações ficam numa linha na própria página.
 * - Fora da moldura (teste de uma página só): no lugar.
 *
 * Renderiza uma vez só, num lugar só: os diálogos das ações não duplicam.
 */
export function PanelActions({
  children,
  mobile,
  mobileRow,
}: {
  children: ReactNode;
  mobile?: ReactNode;
  mobileRow?: ReactNode;
}) {
  const bar = useContext(PanelActionsContext);
  const desktop = useDesktop();
  if (bar && desktop) return bar.slot ? createPortal(children, bar.slot) : null;
  if (bar && mobile !== undefined) {
    return (
      <>
        <TopBarActions>{mobile}</TopBarActions>
        {mobileRow && (
          <div
            data-panel-actions
            className="flex min-w-0 max-w-full flex-nowrap items-stretch gap-2 [&>*]:min-h-[44px] [&>*]:min-w-0 [&>*]:flex-wrap [&>*]:whitespace-normal [&>*]:px-2 [&>*]:py-2"
          >
            {mobileRow}
          </div>
        )}
      </>
    );
  }
  return (
    <div
      data-panel-actions
      className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:min-h-[44px] [&>*]:min-w-0"
    >
      {children}
    </div>
  );
}

const DESKTOP = '(min-width: 768px)';

function subscribeDesktop(cb: () => void) {
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP) : null;
  mq?.addEventListener?.('change', cb);
  return () => mq?.removeEventListener?.('change', cb);
}

/** O `md` do Tailwind, que é onde a barra do topo do painel aparece. */
function useDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => (typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP).matches : false),
    () => false,
  );
}
