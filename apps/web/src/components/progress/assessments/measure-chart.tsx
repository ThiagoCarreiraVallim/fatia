import { assessmentDay, formatMeasure } from '@fatia/api-client';
import { cn } from '@/lib/utils';

/**
 * O gráfico de uma medida ao longo das avaliações (Al-G4, Pn-05b): pontos
 * ligados, o valor em cima e a data embaixo. Os pontos `marked` são as duas
 * datas da comparação.
 */
export function MeasureChart({
  points,
  unit,
  marked = [],
  className,
}: {
  points: Array<{ id: string; takenOn: string; value: number }>;
  unit: string;
  marked?: string[];
  className?: string;
}) {
  if (points.length === 0) {
    return (
      <p className={cn('py-6 text-center text-[13px] text-muted-foreground', className)}>
        Sem esta medida nas avaliações.
      </p>
    );
  }
  const W = 320;
  const H = 120;
  const PAD_X = 22;
  const TOP = 22;
  const BOTTOM = 26;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) =>
    points.length === 1 ? W / 2 : PAD_X + (i * (W - PAD_X * 2)) / (points.length - 1);
  const y = (v: number) => TOP + ((max - v) / span) * (H - TOP - BOTTOM);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn('w-full text-primary', className)}
      role="img"
      aria-label={points
        .map((p) => `${assessmentDay(p.takenOn)}: ${formatMeasure(p.value)} ${unit}`)
        .join(', ')}
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
      {points.map((p, i) => {
        const on = marked.includes(p.id);
        return (
          <g key={p.id}>
            <circle
              cx={x(i)}
              cy={y(p.value)}
              r={on ? 4.5 : 3}
              className={on ? 'fill-primary' : 'fill-muted-foreground'}
            />
            <text
              x={x(i)}
              y={y(p.value) - 8}
              textAnchor="middle"
              className="fill-foreground text-[10px] font-semibold"
            >
              {formatMeasure(p.value)}
            </text>
            <text
              x={x(i)}
              y={H - 6}
              textAnchor="middle"
              className="fill-muted-foreground text-[9px]"
            >
              {assessmentDay(p.takenOn)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
