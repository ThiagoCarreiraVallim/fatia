'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { formatClock } from './format';

export interface SessionMenuItem {
  label: string;
  onSelect: () => void;
  /** Sair sem salvar: vermelho, separado dos outros. */
  destructive?: boolean;
}

const roundButton =
  'anim-press flex h-11 w-11 items-center justify-center rounded-full bg-muted text-foreground';

/**
 * Cabeçalho da sessão (prancha Al-T3): minimizar (a barra do treino em
 * andamento segue nas outras telas), o relógio do treino numa pílula e o
 * finalizar, redondo.
 *
 * O "⋯" ao lado do check (#542, o #473 do app) guarda o que é raro e não cabe
 * na prancha: encerrar o exercício sem as séries que faltam, retomar o
 * encerrado e sair sem salvar. É um menu de verdade (setas, Enter, Esc), não
 * uma folha: no navegador o mouse e o teclado chegam nele.
 */
export function SessionHeader({
  startedAt,
  onFinish,
  menu,
}: {
  startedAt: string;
  onFinish: () => void;
  menu?: SessionMenuItem[];
}) {
  const seconds = useElapsedSeconds(startedAt);
  const regular = menu?.filter((item) => !item.destructive) ?? [];
  const destructive = menu?.filter((item) => item.destructive) ?? [];

  return (
    <div className="flex items-center justify-between gap-2">
      {/* Os lados com a mesma largura: o relógio fica no meio com o "⋯" à direita. */}
      <div className="flex w-[44px] shrink-0 sm:w-[96px]">
        <Link href="/" aria-label="Minimizar treino" className={roundButton}>
          <ChevronDown size={20} aria-hidden />
        </Link>
      </div>
      <span className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-full bg-muted px-2.5 sm:px-4">
        <span aria-hidden className="anim-pulse-dot block h-2 w-2 rounded-full bg-primary" />
        <span
          role="timer"
          aria-label="Tempo de treino"
          className="min-w-0 [overflow-wrap:anywhere] font-display text-lg font-semibold text-foreground tabular-nums"
        >
          {formatClock(seconds)}
        </span>
      </span>
      <div className="flex w-[96px] shrink-0 justify-end gap-2">
        {menu && menu.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Mais opções do treino" className={roundButton}>
                <MoreHorizontal size={20} aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-[min(18rem,calc(100vw-2rem))] rounded-field border-subtle bg-card p-1.5 shadow-[0_20px_40px_-12px_rgba(0,0,0,0.6)]"
            >
              {regular.map((item) => (
                <DropdownMenuItem key={item.label} onSelect={item.onSelect} className={itemClass}>
                  {item.label}
                </DropdownMenuItem>
              ))}
              {regular.length > 0 && destructive.length > 0 && (
                <DropdownMenuSeparator className="bg-subtle" />
              )}
              {destructive.map((item) => (
                <DropdownMenuItem
                  key={item.label}
                  onSelect={item.onSelect}
                  className={cn(itemClass, 'text-danger focus:text-danger')}
                >
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <button
          type="button"
          onClick={onFinish}
          aria-label="Finalizar treino"
          className={roundButton}
        >
          <Check size={20} aria-hidden />
        </button>
      </div>
    </div>
  );
}

const itemClass =
  'min-h-11 cursor-pointer rounded-[12px] px-3 text-[15px] font-semibold text-foreground focus:bg-muted';

/** Os segundos desde o início, de segundo em segundo. */
function useElapsedSeconds(startedAt: string): number {
  const compute = () =>
    Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const [seconds, setSeconds] = useState(compute);

  // Troca de sessão recalcula durante o render, e não num efeito (#187).
  const [previousStartedAt, setPreviousStartedAt] = useState(startedAt);
  if (previousStartedAt !== startedAt) {
    setPreviousStartedAt(startedAt);
    setSeconds(compute());
  }

  useEffect(() => {
    const tick = () =>
      setSeconds(Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)));
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return Number.isFinite(seconds) ? seconds : 0;
}
