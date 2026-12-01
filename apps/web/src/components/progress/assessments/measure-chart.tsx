import { assessmentDay, assessmentMonth, formatMeasure } from '@fatia/api-client';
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
  viewWidth = 320,
}: {
  points: Array<{ id: string; takenOn: string; value: number }>;
  unit: string;
  marked?: string[];
  className?: string;
  /** Largura do desenho: na ficha larga (Pn-05b), maior, para o texto não crescer junto. */
  viewWidth?: number;
}) {
  if (points.length === 0) {
    return (
      <p className={cn('py-6 text-center text-[13px] text-muted-foreground', className)}>
        Sem esta medida nas avaliações.
      </p>
    );
  }
  const W = viewWidth;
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

/**
 * As barras da medida tocada (Al-G4): uma por avaliação, da mais antiga à mais
 * nova, a última em verde, com o mês embaixo. A altura vai de 40% a 100%, como
 * a prancha, para a menor barra não sumir.
 */
export function MeasureBars({
  points,
  unit,
  className,
}: {
  points: Array<{ id: string; takenOn: string; value: number }>;
  unit: string;
  className?: string;
}) {
  if (points.length === 0) {
    return (
      <p className={cn('py-6 text-center text-[13px] text-muted-foreground', className)}>
        Sem esta medida nas avaliações.
      </p>
    );
  }
  const values = points.map((p) => p.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const shown = points.slice(-6);
  return (
    <div
      role="img"
      aria-label={points
        .map((p) => `${assessmentDay(p.takenOn)}: ${formatMeasure(p.value)} ${unit}`)
        .join(', ')}
      className={cn('flex flex-col gap-2', className)}
    >
      <div className="flex h-[120px] items-end gap-2">
        {shown.map((p, i) => (
          <div
            key={p.id}
            title={`${formatMeasure(p.value)} ${unit}`}
            className={cn(
              'flex-1 rounded-[14px]',
              i === shown.length - 1 ? 'bg-primary' : 'bg-surface-3',
            )}
            style={{
              height: `${40 + (max === min ? 60 : ((p.value - min) / (max - min)) * 60)}%`,
            }}
          />
        ))}
      </div>
      <div className="flex gap-2">
        {shown.map((p) => (
          <span key={p.id} className="flex-1 text-center text-[13px] text-muted-foreground">
            {assessmentMonth(p.takenOn)}
          </span>
        ))}
      </div>
    </div>
  );
}
