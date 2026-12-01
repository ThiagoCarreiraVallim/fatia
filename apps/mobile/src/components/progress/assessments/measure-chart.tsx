import { View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { assessmentDay, formatMeasure } from '@fatia/api-client';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/**
 * O gráfico de uma medida ao longo das avaliações (Al-G4, #383) — réplica de
 * `apps/web/src/components/progress/assessments/measure-chart.tsx`.
 */
export function MeasureChart({
  points,
  unit,
  marked = [],
}: {
  points: Array<{ id: string; takenOn: string; value: number }>;
  unit: string;
  marked?: string[];
}) {
  if (points.length === 0) {
    return (
      <Text className="py-6 text-center text-[13px] text-muted-foreground">
        Sem esta medida nas avaliações.
      </Text>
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
    <View
      accessible
      accessibilityLabel={points
        .map((p) => `${assessmentDay(p.takenOn)}: ${formatMeasure(p.value)} ${unit}`)
        .join(', ')}
    >
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
        <Path d={d} fill="none" stroke={colors.primary} strokeWidth={2} strokeLinejoin="round" />
        {points.map((p, i) => {
          const on = marked.includes(p.id);
          return (
            <G key={p.id}>
              <Circle
                cx={x(i)}
                cy={y(p.value)}
                r={on ? 4.5 : 3}
                fill={on ? colors.primary : colors.mutedForeground}
              />
              <SvgText
                x={x(i)}
                y={y(p.value) - 8}
                textAnchor="middle"
                fontSize={10}
                fontWeight="600"
                fill={colors.foreground}
              >
                {formatMeasure(p.value)}
              </SvgText>
              <SvgText
                x={x(i)}
                y={H - 6}
                textAnchor="middle"
                fontSize={9}
                fill={colors.mutedForeground}
              >
                {assessmentDay(p.takenOn)}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
