import { calendar } from '@fatia/design';
import { cn } from '@/lib/utils';

/** A área interativa inclui a letra. O ponto continua visível no dia selecionado. */
export function DayMark({
  weekday,
  day,
  selected,
  done,
  tone = 'primary',
}: {
  weekday: string;
  day: number;
  selected: boolean;
  done?: boolean;
  tone?: 'primary' | 'brand';
}) {
  const brand = selected && tone === 'brand';
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'text-[0.6875rem] font-semibold',
          selected ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {weekday}
      </span>
      <b
        aria-hidden
        style={{ width: calendar.diameter, height: calendar.diameter }}
        className={cn(
          'relative inline-flex items-center justify-center rounded-full border font-display text-[min(0.9375rem,5vw)] font-semibold tabular-nums transition-colors duration-fast motion-reduce:transition-none',
          brand
            ? 'border-brand bg-brand text-brand-foreground'
            : selected
              ? 'border-input bg-surface-3 text-foreground'
              : done
                ? 'border-primary-text bg-background text-primary'
                : 'border-border bg-background text-foreground group-hover:bg-muted',
        )}
      >
        {day}
        {done && (
          <span
            className={cn(
              'absolute bottom-[3px] h-1 w-1 rounded-full',
              brand ? 'bg-brand-foreground' : 'bg-primary-text',
            )}
          />
        )}
      </b>
    </>
  );
}
