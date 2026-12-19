'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { calendar } from '@fatia/design';
import { cn } from '@/lib/utils';
import { moveAnchor, pageIndexOf, weekPages } from './week-pager-math';

/** Até onde a faixa arrasta: três anos para trás, um para frente (o mesmo do app). */
const RANGE = { back: 156, forward: 52 };
/** Sem evento de rolagem por este tempo, a faixa assentou. */
const SETTLE_MS = 120;
/** Arrasto do mouse, em px, que troca de semana. */
const SWIPE = 48;
/** Arrasto do mouse, em px, a partir do qual o clique no dia não vale. */
const DRAG_SLOP = 6;

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A faixa de dias que arrasta de semana em semana, espelho do `WeekPager` do app
 * (#479; na web, #543). Cada página é uma semana e a rolagem com `scroll-snap`
 * acompanha o dedo e assenta na vizinha; no desktop, o mouse arrasta igual.
 *
 * As páginas são fixas (de `RANGE` em volta da semana de hoje, calculadas uma
 * vez), e só a semana mostrada e as duas vizinhas montam: trocar de semana não
 * troca a lista, então a página que assentou não pisca para recentralizar.
 *
 * `bleed` é o padding do pai: a faixa sai dele e cada página o devolve por
 * dentro, para a semana vizinha entrar pela borda da tela (#477).
 */
export function WeekPager({
  anchor,
  today,
  onAnchorChange,
  renderWeek,
  bleed = 0,
  className,
}: {
  /** Um dia da semana mostrada (o dia escolhido, na Nutrição). */
  anchor: string;
  today: string;
  /** O mesmo dia da semana na semana para onde a pessoa arrastou. */
  onAnchorChange: (anchor: string) => void;
  /** Os sete dias da semana que começa em `monday`. */
  renderWeek: (monday: string) => ReactNode;
  bleed?: number;
  className?: string;
}) {
  // A lista nasce da semana de hoje e não muda depois: assim um índice é
  // sempre a mesma semana, mesmo depois da virada do dia.
  const [pages] = useState(() => weekPages(today, RANGE));
  const index = pageIndexOf(pages, anchor);
  const ref = useRef<HTMLDivElement>(null);
  // A página na tela. O efeito abaixo só rola quando o dia escolhido mudou por
  // fora (a virada do dia, a data na URL), nunca depois de um arrasto.
  const shown = useRef(index);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const latest = useRef({ anchor, onAnchorChange });
  useLayoutEffect(() => {
    latest.current = { anchor, onAnchorChange };
  });

  // Primeira pintura já na semana do dia, sem animar; e de novo a cada mudança
  // de largura (girar o celular, redimensionar a janela).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      if (el.clientWidth) el.scrollLeft = shown.current * el.clientWidth;
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || shown.current === index) return;
    const far = Math.abs(shown.current - index) > 1;
    shown.current = index;
    if (!el.clientWidth) return;
    el.scrollTo({
      left: index * el.clientWidth,
      behavior: far || reducedMotion() ? 'auto' : 'smooth',
    });
  }, [index]);

  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current);
    },
    [],
  );

  const onScroll = () => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = ref.current;
      if (!el?.clientWidth || drag.current) return;
      const to = Math.round(el.scrollLeft / el.clientWidth);
      if (to === shown.current || to < 0 || to >= pages.length) return;
      const from = shown.current;
      shown.current = to;
      latest.current.onAnchorChange(moveAnchor(latest.current.anchor, from, to));
    }, SETTLE_MS);
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Semanas"
      onScroll={onScroll}
      // O mouse não rola uma faixa arrastando: aqui ele arrasta como o dedo.
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0 || !ref.current) return;
        drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        const el = ref.current;
        if (!d || !el) return;
        const dx = e.clientX - d.x;
        if (!d.moved && Math.abs(dx) < DRAG_SLOP) return;
        if (!d.moved) {
          d.moved = true;
          el.setPointerCapture?.(e.pointerId);
          // Sem o ímã durante o arrasto, senão cada pixel volta para a página.
          el.style.scrollSnapType = 'none';
        }
        el.scrollLeft = d.left - dx;
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        const el = ref.current;
        drag.current = null;
        if (!d?.moved || !el?.clientWidth) return;
        justDragged.current = true;
        el.releasePointerCapture?.(e.pointerId);
        // Uma semana por gesto, como o `snap-always` do toque; e basta um
        // arrasto curto (o mesmo limiar do swipe de antes), não meia faixa.
        const dx = e.clientX - d.x;
        const step = Math.abs(dx) >= SWIPE ? -Math.sign(dx) : 0;
        const to = Math.max(0, Math.min(pages.length - 1, shown.current + step));
        el.style.scrollSnapType = '';
        el.scrollTo({ left: to * el.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
        onScroll();
      }}
      onClickCapture={(e) => {
        // O soltar do arrasto não escolhe o dia que estava embaixo do mouse.
        if (!justDragged.current) return;
        justDragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      style={bleed ? { marginInline: -bleed } : undefined}
      className={cn(
        'flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain',
        '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      {pages.map((monday, i) => {
        const near = Math.abs(i - index) <= 1;
        return (
          <div
            key={monday}
            // Só a semana mostrada fica ao alcance do teclado e do leitor de tela.
            inert={i !== index}
            aria-hidden={i !== index || undefined}
            style={
              bleed
                ? {
                    paddingInline: `clamp(0px, (100% - ${calendar.days * calendar.target}px) / 2, ${bleed}px)`,
                  }
                : undefined
            }
            className="w-full shrink-0 snap-start snap-always"
          >
            {near ? renderWeek(monday) : null}
          </div>
        );
      })}
    </div>
  );
}
