'use client';

import { useEffect } from 'react';
import { useDiscardGuard } from './discard-guard';

type Traversal = Event & {
  navigationType: string;
  destination: { key: string; sameDocument: boolean; url: string };
};
interface PageNavigation {
  addEventListener(type: 'navigate', listener: (event: Traversal) => void): void;
  removeEventListener(type: 'navigate', listener: (event: Traversal) => void): void;
  traverseTo(key: string): unknown;
}

/** Protege uma página de edição sem criar entradas artificiais no histórico. */
export function PageDiscardGuard({ dirty }: { dirty: boolean }) {
  const { confirm, dialog } = useDiscardGuard(dirty);
  useEffect(() => {
    if (!dirty) return;
    const { navigation } = window as { navigation?: PageNavigation };
    // Repetir o clique preserva o destino, o retorno e o foco do Link original.
    let resuming = false;
    let approvedPath: string | undefined;
    function clicked(event: MouseEvent) {
      if (
        resuming ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.shiftKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (
        !link ||
        link.origin !== location.origin ||
        link.pathname === location.pathname ||
        link.hasAttribute('download') ||
        (link.target && link.target !== '_self')
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      confirm(() => {
        // A seta pode acionar history.back() em vez de abrir um novo link.
        approvedPath = link.pathname;
        resuming = true;
        try {
          link.click();
        } finally {
          resuming = false;
        }
      });
    }

    // O popstate já chega depois da troca. A Navigation API permite perguntar antes.
    function traversing(event: Traversal) {
      if (
        !event.cancelable ||
        event.navigationType !== 'traverse' ||
        !event.destination.sameDocument ||
        new URL(event.destination.url).pathname === location.pathname
      )
        return;
      const target = new URL(event.destination.url).pathname;
      if (target === approvedPath) {
        approvedPath = undefined;
        return;
      }
      event.preventDefault();
      confirm(() => {
        approvedPath = target;
        navigation?.traverseTo(event.destination.key);
      });
    }
    function unloading(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('click', clicked, true);
    window.addEventListener('beforeunload', unloading);
    navigation?.addEventListener('navigate', traversing);
    return () => {
      window.removeEventListener('click', clicked, true);
      window.removeEventListener('beforeunload', unloading);
      navigation?.removeEventListener('navigate', traversing);
    };
  }, [confirm, dirty]);
  return dialog;
}
