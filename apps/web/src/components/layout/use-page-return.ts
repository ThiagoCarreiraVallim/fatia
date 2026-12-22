'use client';

import { useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { duration } from '@fatia/design';

interface Origin {
  from: string;
  to: string;
  href: string;
  occurrence: number;
  scroll: number;
  panelScroll: number;
  length: number;
}

function linksTo(href: string) {
  return Array.from(document.links).filter((link) => link.href === href);
}

interface HistoryEntries {
  currentEntry: { index: number } | null;
  entries(): { url: string | null }[];
}

/**
 * O pai está logo atrás no histórico? `history.length` não cresce quando a visita
 * ocupa o lugar da entrada à frente (depois de uma volta) nem no limite de 50 do
 * navegador, então só serve onde a Navigation API não existe.
 */
function isPreviousEntry(parent: string, lengthBefore: number) {
  const { navigation } = window as { navigation?: HistoryEntries };
  if (!navigation) return lengthBefore + 1 === history.length;
  const index = navigation.currentEntry?.index ?? 0;
  const url = navigation.entries()[index - 1]?.url;
  return !!url && new URL(url).pathname === parent;
}

/** O título pode chegar depois do esqueleto. Não roubar o foco de um campo ou diálogo. */
function focusPage(origin?: Origin, initial = false) {
  let observer: MutationObserver | undefined;
  let timer: ReturnType<typeof setTimeout>;
  function stop() {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    clearTimeout(timer);
    window.removeEventListener('pointerdown', stop, true);
    window.removeEventListener('keydown', stop, true);
    window.removeEventListener('wheel', stop);
  }
  function focus() {
    const panel = document.querySelector<HTMLElement>('[data-page-scroll]');
    if (
      (initial &&
        (location.hash ||
          window.scrollY ||
          panel?.scrollTop ||
          document.activeElement !== document.body)) ||
      document.querySelector('[aria-modal="true"]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable=true]')
    ) {
      stop();
      return;
    }
    const target = origin
      ? linksTo(origin.href)[origin.occurrence]
      : Array.from(
          document.querySelectorAll<HTMLElement>('header h1, main h1, main [role="heading"]'),
        ).find(
          (el) =>
            !el.closest('[inert], [hidden], [aria-hidden="true"]') &&
            (el.checkVisibility?.() ?? true),
        );
    if (!target || target.closest('[inert], [hidden], [aria-hidden="true"]')) return;
    // No computador quem rola é o conteúdo, com o topo e a lateral fixos.
    if (panel) panel.scrollTop = origin?.panelScroll ?? 0;
    if (origin && window.scrollY !== origin.scroll) {
      window.scrollTo({ top: origin.scroll, behavior: 'instant' });
    }
    if (!target.hasAttribute('tabindex') && target.tagName !== 'A') target.tabIndex = -1;
    target.focus({ preventScroll: true });
    stop();
  }
  window.addEventListener('pointerdown', stop, true);
  window.addEventListener('keydown', stop, true);
  window.addEventListener('wheel', stop, { passive: true });
  const frame = requestAnimationFrame(() => {
    observer = new MutationObserver(focus);
    observer.observe(document.body, { subtree: true, childList: true });
    timer = setTimeout(stop, duration.toast);
    focus();
  });
  return stop;
}

/**
 * Só lembra cliques deste layout enquanto ele existe. A seta continua seguindo o
 * mapa (ADR 040). Quando o pai é a entrada anterior, voltar a ela também recupera
 * consulta, rolagem e foco. Não confiar em history.length sozinho ou no referrer.
 */
export function usePageReturn() {
  const pathname = usePathname();
  const current = useRef(pathname);
  const origins = useRef<Origin[]>([]);
  const pending = useRef<Origin | null>(null);
  const traversing = useRef(false);

  useEffect(() => {
    let last: { href: string; time: number; x: number; y: number } | undefined;
    // O segundo toque pode acertar outro controle se o destino já apareceu.
    // Só bloquear gestos no mesmo ponto e instante. O teclado continua livre.
    function repeatedPress(event: MouseEvent) {
      if (
        !last ||
        (!event.detail && event.type === 'click') ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.shiftKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      if (
        last.href !== location.href ||
        event.timeStamp - last.time > duration.fast ||
        Math.abs(event.clientX - last.x) > 4 ||
        Math.abs(event.clientY - last.y) > 4
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    function clicked(event: MouseEvent) {
      if (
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
      if (last?.href === link.href && event.timeStamp - last.time < duration.base) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      last = { href: link.href, time: event.timeStamp, x: event.clientX, y: event.clientY };
      traversing.current = false;
      pending.current = {
        from: location.pathname,
        to: link.pathname,
        href: link.href,
        occurrence: linksTo(link.href).indexOf(link),
        scroll: window.scrollY,
        panelScroll: document.querySelector<HTMLElement>('[data-page-scroll]')?.scrollTop ?? 0,
        length: history.length,
      };
    }
    function popped() {
      traversing.current = location.pathname !== current.current;
      pending.current = null;
      last = undefined;
    }
    window.addEventListener('pointerdown', repeatedPress, true);
    window.addEventListener('mousedown', repeatedPress, true);
    window.addEventListener('click', repeatedPress, true);
    document.addEventListener('click', clicked, true);
    window.addEventListener('popstate', popped);
    return () => {
      window.removeEventListener('pointerdown', repeatedPress, true);
      window.removeEventListener('mousedown', repeatedPress, true);
      window.removeEventListener('click', repeatedPress, true);
      document.removeEventListener('click', clicked, true);
      window.removeEventListener('popstate', popped);
    };
  }, []);

  useEffect(() => {
    // Após cadastro ou login, o layout monta já no destino. Uma visita
    // restaurada pelo navegador conserva a posição e o foco que recebeu.
    if (current.current === pathname) return focusPage(undefined, true);
    const previous = origins.current.at(-1);
    const entry = pending.current;
    let origin: Origin | undefined;
    // Com o carregamento intermediário do Next a primeira rota pode montar
    // antes de o servidor substituir /chat pelo endereço de uma conversa.
    const chatRedirect = /^\/chat\/[\da-f-]{36}$/i.test(pathname);
    if (traversing.current && previous?.from === pathname && previous.to === current.current) {
      origin = origins.current.pop();
    } else if (
      !entry &&
      !traversing.current &&
      chatRedirect &&
      current.current === '/chat' &&
      previous?.to === '/chat'
    ) {
      previous.to = pathname;
    } else if (
      entry?.from === current.current &&
      (entry.to === pathname || (entry.to === '/chat' && chatRedirect))
    ) {
      origins.current = [...origins.current.slice(-19), { ...entry, to: pathname }];
    } else {
      origins.current = [];
    }
    current.current = pathname;
    pending.current = null;
    traversing.current = false;
    return focusPage(origin);
  }, [pathname]);

  return useCallback((parent: string) => {
    const source = origins.current.at(-1);
    if (
      !source ||
      source.to !== location.pathname ||
      source.from !== parent ||
      !isPreviousEntry(parent, source.length)
    )
      return false;
    history.back();
    return true;
  }, []);
}
