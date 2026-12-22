'use client';

import * as React from 'react';
import { Drawer as DrawerPrimitive } from 'vaul';
import { cn } from '@/lib/utils';
import {
  DrawerAskContext,
  DrawerGuardContext,
  isDismissSwipe,
  type DrawerGuard,
} from './drawer-guard';

/**
 * Folha inferior (prancha Componentes · Folha): sobe em 550 ms, arrastar para
 * baixo fecha, ações no fim. No desktop (`md+`) a mesma folha abre como painel
 * lateral de 480 px à direita, em vez de um celular esticado no meio da tela.
 */
const DESKTOP = '(min-width: 768px)';

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia?.(DESKTOP);
  media?.addEventListener?.('change', onChange);
  return () => media?.removeEventListener?.('change', onChange);
}

export function useIsDesktop(): boolean {
  return React.useSyncExternalStore(
    subscribeDesktop,
    () => !!window.matchMedia?.(DESKTOP).matches,
    () => false,
  );
}

const Drawer = ({
  shouldScaleBackground = true,
  direction,
  dismissible = true,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root>) => {
  const desktop = useIsDesktop();
  // Quem tem rascunho mexido dentro da folha (`useDiscardGuard`, #543). Com
  // algum registrado, o vaul deixa de fechar sozinho (arrasto, toque fora, Esc)
  // e o `DrawerContent` pergunta no lugar.
  const [guards, setGuards] = React.useState<Record<string, () => void>>({});
  const ask = (Object.values(guards)[0] as (() => void) | undefined) ?? null;
  const latestOnOpenChange = React.useRef(onOpenChange);
  React.useLayoutEffect(() => {
    latestOnOpenChange.current = onOpenChange;
  });
  const guard = React.useMemo<DrawerGuard>(
    () => ({
      setGuard: (id, fn) =>
        setGuards((prev) => {
          if (fn) return prev[id] === fn ? prev : { ...prev, [id]: fn };
          if (!(id in prev)) return prev;
          const rest = { ...prev };
          delete rest[id];
          return rest;
        }),
      discard: () => latestOnOpenChange.current?.(false),
    }),
    [],
  );
  return (
    <DrawerGuardContext.Provider value={guard}>
      <DrawerAskContext.Provider value={ask}>
        <DrawerPrimitive.Root
          shouldScaleBackground={desktop ? false : shouldScaleBackground}
          direction={direction ?? (desktop ? 'right' : 'bottom')}
          dismissible={ask ? false : dismissible}
          onOpenChange={onOpenChange}
          {...props}
        />
      </DrawerAskContext.Provider>
    </DrawerGuardContext.Provider>
  );
};
Drawer.displayName = 'Drawer';

const DrawerTrigger = DrawerPrimitive.Trigger;
const DrawerPortal = DrawerPrimitive.Portal;
/**
 * Com rascunho, o vaul ignora o fechar (está `dismissible={false}`): o "x"
 * pergunta no lugar de não fazer nada.
 */
const DrawerClose = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Close>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Close>
>(({ onClick, ...props }, ref) => {
  const ask = React.useContext(DrawerAskContext);
  return (
    <DrawerPrimitive.Close
      ref={ref}
      onClick={(e) => {
        onClick?.(e);
        if (ask && !e.defaultPrevented) {
          e.preventDefault();
          ask();
        }
      }}
      {...props}
    />
  );
});
DrawerClose.displayName = 'DrawerClose';

const DrawerOverlay = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/55 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:duration-300 motion-reduce:animate-none',
      className,
    )}
    {...props}
  />
));
DrawerOverlay.displayName = DrawerPrimitive.Overlay.displayName;

const DrawerContent = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Content>
>(
  (
    {
      className,
      children,
      onOpenAutoFocus,
      onCloseAutoFocus,
      onFocusCapture,
      onPointerDownOutside,
      onEscapeKeyDown,
      onPointerDown,
      onPointerUp,
      ...props
    },
    ref,
  ) => {
    const ask = React.useContext(DrawerAskContext);
    // As folhas controladas nem sempre usam DrawerTrigger. Nesse caso, o Radix
    // não conhece o botão ao qual deve devolver o foco.
    const opener = React.useRef<HTMLElement | null>(null);
    // Onde começou o gesto de fechar, enquanto há rascunho (a folha não arrasta).
    const swipe = React.useRef<{ x: number; y: number } | null>(null);
    return (
      <DrawerPortal>
        <DrawerOverlay />
        <DrawerPrimitive.Content
          ref={ref}
          onFocusCapture={(event) => {
            // Um campo com autoFocus recebe foco antes do onOpenAutoFocus do
            // Radix. O elemento anterior ainda está disponível neste evento.
            const from = event.relatedTarget;
            if (
              !opener.current &&
              from instanceof HTMLElement &&
              from !== document.body &&
              !event.currentTarget.contains(from)
            ) {
              opener.current = from;
            }
            onFocusCapture?.(event);
          }}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 mt-24 flex h-auto max-h-[92vh] flex-col rounded-t-sheet border-t border-border-strong bg-card shadow-[0_-20px_50px_-20px_rgba(0,0,0,0.8)]',
            // Desktop: painel lateral de 480 px.
            'data-[vaul-drawer-direction=right]:inset-x-auto data-[vaul-drawer-direction=right]:inset-y-0 data-[vaul-drawer-direction=right]:right-0 data-[vaul-drawer-direction=right]:mt-0 data-[vaul-drawer-direction=right]:h-full data-[vaul-drawer-direction=right]:max-h-none data-[vaul-drawer-direction=right]:w-[480px] data-[vaul-drawer-direction=right]:max-w-full data-[vaul-drawer-direction=right]:rounded-none data-[vaul-drawer-direction=right]:rounded-l-sheet',
            className,
          )}
          onOpenAutoFocus={(e) => {
            onOpenAutoFocus?.(e);
            if (e.defaultPrevented || !(e.target instanceof HTMLElement)) return;
            const active = document.activeElement;
            if (
              active instanceof HTMLElement &&
              !e.target.contains(active) &&
              active !== document.body
            ) {
              opener.current = active;
            }
            const heading = e.target.querySelector<HTMLElement>('[data-drawer-title]');
            if (!heading || e.target.contains(active)) return;
            e.preventDefault();
            heading.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(e) => {
            onCloseAutoFocus?.(e);
            const target = opener.current;
            opener.current = null;
            if (e.defaultPrevented || !target?.isConnected || target.closest('[inert]')) return;
            if (
              document.activeElement !== document.body &&
              e.target instanceof HTMLElement &&
              !e.target.contains(document.activeElement)
            )
              return;
            e.preventDefault();
            target.focus({ preventScroll: true });
          }}
          onPointerDownOutside={(e) => {
            onPointerDownOutside?.(e);
            if (ask && !e.defaultPrevented) {
              e.preventDefault();
              ask();
            }
          }}
          onEscapeKeyDown={(e) => {
            onEscapeKeyDown?.(e);
            if (ask && !e.defaultPrevented) {
              e.preventDefault();
              ask();
            }
          }}
          onPointerDown={(e) => {
            onPointerDown?.(e);
            // O evento de uma folha aberta por cima (a própria pergunta) sobe
            // pela árvore do React até aqui: só conta o que é desta folha.
            swipe.current =
              ask && e.currentTarget.contains(e.target as Node) && !startsInScrolled(e)
                ? { x: e.clientX, y: e.clientY }
                : null;
          }}
          onPointerUp={(e) => {
            onPointerUp?.(e);
            const start = swipe.current;
            swipe.current = null;
            if (!ask || !start) return;
            const direction =
              e.currentTarget.getAttribute('data-vaul-drawer-direction') ?? 'bottom';
            if (isDismissSwipe(start, { x: e.clientX, y: e.clientY }, direction)) ask();
          }}
          {...props}
        >
          <div
            aria-hidden
            className="mx-auto mt-3 h-[5px] w-10 rounded-full bg-faint [[data-vaul-drawer-direction=right]_&]:hidden"
          />
          {children}
        </DrawerPrimitive.Content>
      </DrawerPortal>
    );
  },
);
DrawerContent.displayName = 'DrawerContent';

/**
 * O mesmo critério do vaul para não arrastar: o gesto que começa numa lista
 * rolada (ou num campo) é rolagem ou seleção, não fechar a folha.
 */
function startsInScrolled(e: React.PointerEvent<HTMLElement>): boolean {
  let el = e.target as HTMLElement | null;
  while (el && el !== e.currentTarget) {
    if (el.matches('input, textarea, select, [contenteditable="true"]')) return true;
    if (el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

const DrawerHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('grid gap-1.5 p-4 pb-0 text-left', className)} {...props} />
);
DrawerHeader.displayName = 'DrawerHeader';

const DrawerFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('mt-auto flex flex-col gap-2 p-4', className)} {...props} />
);
DrawerFooter.displayName = 'DrawerFooter';

const DrawerTitle = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Title
    ref={ref}
    data-drawer-title=""
    tabIndex={-1}
    className={cn('text-lg font-semibold leading-none tracking-tight', className)}
    {...props}
  />
));
DrawerTitle.displayName = DrawerPrimitive.Title.displayName;

const DrawerDescription = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DrawerDescription.displayName = DrawerPrimitive.Description.displayName;

export {
  Drawer,
  DrawerTrigger,
  DrawerPortal,
  DrawerClose,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
