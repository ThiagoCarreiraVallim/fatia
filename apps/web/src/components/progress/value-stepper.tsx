'use client';

import { forwardRef } from 'react';
import { Icon } from '@/components/ui/icon';

/**
 * O número grande com − e + da prancha Al-G7. Continua digitável: o − e o + são para o
 * ajuste fino, e quem pesa 20 kg a menos que o último registro digita.
 */
export const ValueStepper = forwardRef<
  HTMLInputElement,
  {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    step: number;
    /** Ponto de partida do − e + com o campo vazio (o último registro). */
    base: number | null;
    unit: string;
    decimals: number;
    placeholder?: string;
    /**
     * `lg`: o número grande do G7. `sm`: o `.stepper` compacto do G10 (− 68 kg +), numa
     * pílula à direita do rótulo.
     */
    size?: 'lg' | 'sm' | 'xl';
    invalid?: boolean;
    showError?: boolean;
    onFocusChange?: (focused: boolean) => void;
    adjust?: (current: number, delta: number) => number;
  }
>(function ValueStepper(
  {
    id,
    label,
    value,
    onChange,
    step,
    base,
    unit,
    decimals,
    placeholder,
    invalid,
    showError = invalid,
    onFocusChange,
    adjust,
    size = 'lg',
  },
  ref,
) {
  const large = size === 'xl';
  const adjustment = large ? ' ' + String(step).replace('.', ',') + ' ' + unit : '';
  const shownValue = value.trim() ? Number(value.replace(',', '.')) : (base ?? 0);
  const cannotStep = (delta: number) =>
    !!adjust && ((!!invalid && !!value.trim()) || adjust(shownValue, delta) === shownValue);
  const lowerLimit = cannotStep(-step);
  const upperLimit = cannotStep(step);
  const bump = (dir: 1 | -1) => {
    const current =
      value.trim() === '' ? (base ?? 0) : Number(large ? value.replace(',', '.') : value);
    if (!Number.isFinite(current)) return;
    const next = adjust ? adjust(current, dir * step) : Math.max(0, current + dir * step);
    const shown = decimals ? next.toFixed(decimals) : String(Math.round(next));
    onChange(large ? shown.replace('.', ',') : shown);
  };
  // O campo cresce com o número, para a unidade ficar colada nele (70,2kg), como na prancha.
  const chars = Math.max(2, (value || placeholder || '').length);
  const input = (
    <input
      id={id}
      ref={ref}
      type={large ? 'text' : 'number'}
      aria-invalid={showError}
      autoComplete={large ? 'off' : undefined}
      aria-describedby={showError ? `${id}-error` : undefined}
      onFocus={(event) => {
        if (large) event.currentTarget.select();
        onFocusChange?.(true);
      }}
      onBlur={() => onFocusChange?.(false)}
      inputMode={decimals ? 'decimal' : 'numeric'}
      step={large ? undefined : decimals ? String(1 / 10 ** decimals) : '1'}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: `${chars + 0.3}ch`, minWidth: large ? 52 : undefined }}
      className={`bg-transparent font-display font-bold leading-none tabular-nums outline-none [appearance:textfield] placeholder:text-faint focus-visible:rounded-field focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${large ? 'min-h-11 supports-[field-sizing:content]:!w-auto [field-sizing:content] text-right text-[clamp(2.5rem,13vw,3.5rem)] tracking-[-0.04em]' : size === 'sm' ? 'text-center text-[18px]' : 'text-right text-[44px]'}`}
    />
  );
  if (size === 'sm') {
    return (
      <div className="flex items-center gap-1.5 rounded-[14px] bg-muted p-1">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <button
          type="button"
          aria-label="Menos"
          disabled={lowerLimit}
          onClick={() => bump(-1)}
          className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-card text-foreground"
        >
          <span aria-hidden className="h-0.5 w-3 bg-current" />
        </button>
        <div className="flex min-w-[56px] items-baseline justify-center gap-1">
          {input}
          <span className="font-display text-[18px] font-bold">{unit}</span>
        </div>
        <button
          type="button"
          aria-label="Mais"
          disabled={upperLimit}
          onClick={() => bump(1)}
          className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-card text-foreground"
        >
          <Icon name="plus" size={16} />
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1 w-full">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div
        className={
          large
            ? 'grid w-full grid-cols-2 items-center justify-items-center gap-y-2 min-[390px]:grid-cols-[56px_minmax(0,1fr)_56px]'
            : 'flex items-center justify-center gap-4'
        }
      >
        <button
          type="button"
          aria-label={`Menos${adjustment}`}
          disabled={lowerLimit}
          onClick={() => bump(-1)}
          className={
            large
              ? 'anim-press flex h-14 w-14 items-center justify-center rounded-field disabled:opacity-40 bg-muted text-foreground'
              : 'flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-muted text-foreground'
          }
        >
          <span aria-hidden className="h-0.5 w-3 bg-current" />
        </button>
        <div
          className={
            large
              ? 'col-span-2 row-start-1 flex min-w-0 max-w-full items-baseline justify-center gap-1 min-[390px]:col-span-1 min-[390px]:col-start-2'
              : 'flex min-w-[150px] items-baseline justify-center'
          }
        >
          {input}
          <span className="font-display text-[22px] font-semibold text-muted-foreground">
            {unit}
          </span>
        </div>
        <button
          type="button"
          aria-label={`Mais${adjustment}`}
          disabled={upperLimit}
          onClick={() => bump(1)}
          className={
            large
              ? 'anim-press flex h-14 w-14 items-center justify-center rounded-field disabled:opacity-40 bg-primary text-primary-foreground'
              : 'flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-muted text-foreground'
          }
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
});
