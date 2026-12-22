'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  dayNutrientBar,
  dayNutrientRangeText,
  dayNutrientStatusText,
  formatNutrientAmount,
  type DayNutrient,
} from '@fatia/api-client';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { todayCard } from '@/components/today/parts';
import { centeredScrollX } from '@/components/ui/scroll-into-view';
import { cn } from '@/lib/utils';

const MACROS = ['protein_g', 'carbs_g', 'fat_g'];
/** A chave do chip "Todos" na faixa (nenhum nutriente tem chave vazia). */
const ALL = '';

/**
 * O dia em faixas (prancha Al-N1): "Todos" mostra calorias, macros e os
 * micronutrientes com meta; um chip mostra só aquele nutriente, com o estado
 * escrito ("faltam 300 kcal"), nunca só a cor.
 */
export function DayNutrientsCard({
  nutrients,
  selected,
  onSelect,
}: {
  nutrients: DayNutrient[];
  /** Chave do nutriente escolhido; `null` é "Todos". */
  selected: string | null;
  onSelect: (key: string | null) => void;
}) {
  const one = selected ? nutrients.find((n) => n.key === selected) : undefined;
  const kcal = nutrients.find((n) => n.key === 'kcal');
  const macros = nutrients.filter((n) => MACROS.includes(n.key));
  const micros = nutrients.filter((n) => n.key !== 'kcal' && !MACROS.includes(n.key));

  // O chip escolhido rola para o meio da faixa (#478 no app; #543 na web):
  // tocar num micro lá do fim do cartão escolhe um chip que estava fora da tela.
  const row = useRef<HTMLDivElement>(null);
  const activeKey = one?.key ?? ALL;
  const placed = useRef(false);
  useEffect(() => {
    const el = row.current;
    const chip = el
      ? Array.from(el.querySelectorAll<HTMLElement>('[data-chip]')).find(
          (c) => c.dataset.chip === activeKey,
        )
      : undefined;
    // Na chegada (voltou com um micro escolhido), já no lugar; depois, animado.
    const animate =
      placed.current && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    placed.current = true;
    if (!el || !chip || !el.clientWidth) return;
    const left = centeredScrollX(
      { x: chip.offsetLeft, width: chip.offsetWidth },
      el.clientWidth,
      el.scrollWidth,
    );
    el.scrollTo?.({ left, behavior: animate ? 'smooth' : 'auto' });
  }, [activeKey]);

  return (
    <div className="space-y-3">
      {/* Até a borda da tela e sem barra de rolagem (#477): a Nutrição tem `px-5`. */}
      <div
        ref={row}
        className="relative -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Nutriente"
      >
        {[{ key: ALL, label: 'Todos' }, ...nutrients].map((n) => (
          <Chip
            key={n.key}
            className="min-h-11 after:inset-0"
            data-chip={n.key}
            selected={activeKey === n.key}
            onClick={() => onSelect(n.key === ALL ? null : n.key)}
          >
            {n.label}
          </Chip>
        ))}
        <Link
          href="/nutrition/nutrient-targets"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-chip border border-border-strong px-3.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <Icon name="plus" size={16} />
          Nutriente
        </Link>
      </div>

      {one ? (
        <OneNutrient n={one} />
      ) : (
        <div className={cn(todayCard, 'gap-4 p-[18px]')}>
          {kcal && (
            <button
              type="button"
              onClick={() => onSelect('kcal')}
              aria-label={`${kcal.label}, ${formatNutrientAmount(kcal.value, kcal.unit)}`}
              className="flex flex-col gap-2 text-left"
            >
              <span className="flex flex-wrap items-end justify-between gap-3">
                <span className="flex items-baseline gap-1.5">
                  <span className="font-display text-[40px] font-bold leading-none tracking-[-0.03em] tabular-nums">
                    {formatNutrientAmount(kcal.value, '').trim()}
                  </span>
                  <span className="text-sm text-muted-foreground">kcal</span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="text-xs text-muted-foreground">faixa do dia</span>
                  <b className="text-sm tabular-nums">{dayNutrientRangeText(kcal)}</b>
                </span>
              </span>
              <RangeBar n={kcal} tall />
            </button>
          )}
          {macros.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-3.5 border-t border-subtle pt-3.5">
              {macros.map((n) => (
                <NutrientCell key={n.key} n={n} onSelect={onSelect} />
              ))}
            </div>
          )}
          {micros.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-3.5 border-t border-subtle pt-3.5">
              {micros.map((n) => (
                <NutrientCell key={n.key} n={n} onSelect={onSelect} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NutrientCell({ n, onSelect }: { n: DayNutrient; onSelect: (key: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(n.key)}
      aria-label={`${n.label}, ${formatNutrientAmount(n.value, n.unit)}`}
      className="flex min-h-11 min-w-0 flex-col gap-1.5 text-left"
    >
      <span className="break-words text-xs text-muted-foreground">{n.label}</span>
      <b className="text-base tabular-nums">
        {formatNutrientAmount(n.value, '').trim()}
        <span className="text-xs font-normal text-muted-foreground"> {n.unit}</span>
      </b>
      <RangeBar n={n} />
      <span className="text-[11px] tabular-nums text-muted-foreground">
        {dayNutrientRangeText(n)}
      </span>
    </button>
  );
}

const STATUS_CLASS: Record<DayNutrient['status'], string> = {
  under: 'bg-surface-3 text-foreground',
  ok: 'bg-primary-soft text-primary',
  over: 'bg-[hsl(var(--danger)/0.12)] text-danger',
  none: 'bg-surface-3 text-muted-foreground',
};

function OneNutrient({ n }: { n: DayNutrient }) {
  const bar = dayNutrientBar(n);
  const isGoal = n.key === 'kcal' || MACROS.includes(n.key);
  return (
    <div className={todayCard}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{n.label}</span>
        <span
          className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', STATUS_CLASS[n.status])}
        >
          {dayNutrientStatusText(n)}
        </span>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <span className="flex items-baseline gap-1.5">
          <span className="font-display text-4xl font-bold tabular-nums">
            {formatNutrientAmount(n.value, '').trim()}
          </span>
          <span className="text-sm text-muted-foreground">{n.unit}</span>
        </span>
        <span className="flex flex-col items-end">
          <span className="text-xs text-muted-foreground">
            {n.min != null && n.max != null ? 'faixa do dia' : n.min != null ? 'mínimo' : 'limite'}
          </span>
          <b className="text-sm tabular-nums">{dayNutrientRangeText(n)}</b>
        </span>
      </div>
      <RangeBar n={n} tall />
      {bar.lo == null && bar.hi == null && (
        <p className="text-xs text-muted-foreground">Sem meta para este nutriente.</p>
      )}
      <Link
        href={isGoal ? '/nutrition/goals' : '/nutrition/nutrient-targets'}
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-primary"
      >
        {bar.lo == null && bar.hi == null ? 'Definir meta' : 'Ajustar meta'}
        <Icon name="chevR" size={16} />
      </Link>
    </div>
  );
}

/** A cor de cada nutriente, como na prancha (`N` do script de Al-N1). */
const NUTRIENT_COLOR: Record<string, { fill: string; band: string }> = {
  kcal: { fill: 'bg-primary', band: 'bg-primary/20' },
  protein_g: { fill: 'bg-protein', band: 'bg-protein/20' },
  carbs_g: { fill: 'bg-carbs', band: 'bg-carbs/20' },
  fat_g: { fill: 'bg-fat', band: 'bg-fat/20' },
  fiber_g: { fill: 'bg-water', band: 'bg-water/20' },
  sodium_mg: { fill: 'bg-steps', band: 'bg-steps/20' },
  caffeine_mg: { fill: 'bg-muted-foreground', band: 'bg-muted-foreground/20' },
};

/** Barra com a faixa marcada por trás do preenchido e um traço em cada ponta dela. */
function RangeBar({ n, tall = false }: { n: DayNutrient; tall?: boolean }) {
  const bar = dayNutrientBar(n);
  const lo = bar.lo ?? 0;
  const hi = bar.hi ?? 100;
  const color = NUTRIENT_COLOR[n.key] ?? NUTRIENT_COLOR.kcal!;
  return (
    <div aria-hidden className={cn('relative w-full shrink-0', tall ? 'h-3' : 'h-1.5')}>
      <div className="absolute inset-0 overflow-hidden rounded-full bg-surface-3">
        {(bar.lo != null || bar.hi != null) && (
          <span
            className={cn('absolute inset-y-0', color.band)}
            style={{ left: `${lo}%`, width: `${Math.max(0, hi - lo)}%` }}
          />
        )}
        <span
          className={cn(
            'absolute inset-y-0 left-0 rounded-full transition-[width] duration-[400ms] ease-ds',
            n.status === 'over' ? 'bg-danger' : color.fill,
          )}
          style={{ width: `${bar.fill}%` }}
        />
      </div>
      {[bar.lo, bar.hi].map((at, i) =>
        at == null ? null : (
          <span
            key={i}
            className="absolute -inset-y-[3px] -ml-px w-0.5 rounded-[1px] bg-foreground"
            style={{ left: `${at}%` }}
          />
        ),
      )}
    </div>
  );
}
