'use client';

import { useEffect } from 'react';
import { Toaster as Sonner, toast, useSonner } from 'sonner';
import { duration as motion } from '@fatia/design';
import { useThemePreference } from '@/lib/theme-preference';
import { toastsToDismiss } from './toast-queue';

/**
 * Avisos curtos (`toast()` do `sonner`), como o "Apagado · Desfazer" dos
 * registros pequenos. Cai do topo com mola (prancha Movimento · Toast), fundo
 * claro sobre o escuro (e o contrário no claro), e some em 2,5 s; com ação
 * ("Desfazer") fica 5 s (`toastDuration`), porque 2,5 s não dá para ler e
 * alcançar o botão (WCAG 2.2.1). O `sonner` já anuncia em região viva.
 *
 * Um por vez (#542, como o #471 do app): chegando outro, o da tela sai subindo
 * e o novo entra de cima depois dele (`.anim-toast` em `globals.css`), em vez
 * de empilhar um sobre o outro.
 */
export function Toaster() {
  const { theme } = useThemePreference();
  return (
    <>
      <Sonner
        theme={theme}
        position="top-center"
        duration={motion.toast}
        visibleToasts={1}
        offset={16}
        mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
        toastOptions={{
          classNames: {
            toast:
              'anim-toast !rounded-field !border-0 !bg-foreground !text-background !font-bold !text-sm !shadow-[0_16px_30px_-12px_rgba(0,0,0,0.7)]',
            actionButton: '!min-h-[44px] !bg-transparent !font-bold !text-background !underline',
          },
        }}
      />
      <OneToastAtATime />
    </>
  );
}

/** Dispensa os toasts mais velhos assim que chega um novo (`toastsToDismiss`). */
function OneToastAtATime() {
  const { toasts } = useSonner();
  useEffect(() => {
    for (const id of toastsToDismiss(toasts)) toast.dismiss(id);
  }, [toasts]);
  return null;
}

/** Quanto o toast fica: 2,5 s sem ação, 5 s com "Desfazer". */
export function toastDuration(hasAction: boolean): number {
  return hasAction ? motion.toastWithAction : motion.toast;
}
