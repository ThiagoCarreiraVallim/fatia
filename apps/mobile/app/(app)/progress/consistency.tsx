import { surface } from '@fatia/design';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import {
  CONSISTENCY_RANGE_OPTIONS,
  CONSISTENCY_WEEKDAY_LABELS,
  consistencyAreaRows,
  consistencyWeeks,
  consistencyGridCaption,
  consistencyGridTitle,
  consistencyStats,
  consistencyTip,
  consistencyYearMonths,
  progressApi,
  shortDay,
  type ConsistencyCell,
  type ConsistencyRange,
  type ConsistencyReport,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { ErrorState, LoadingState, Segmented } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ProgressBar, heatColor } from '@/components/progress/progress-ui';
import { colors } from '@/theme/colors';

/**
 * Constância (prancha Al-G12, #382) — réplica de
 * `apps/web/src/components/progress/consistency-screen.tsx`.
 */
export default function ConsistencyScreen() {
  const { fontScale } = useWindowDimensions();
  const [range, setRange] = useState<ConsistencyRange>('month');
  const query = useQuery({
    queryKey: ['progress', 'consistency', range],
    queryFn: () => progressApi.consistency(range),
  });
  const report = query.data;
  const areaColor: Record<string, string> = {
    primary: colors.primary,
    protein: colors.protein,
    water: colors.water,
    steps: colors.steps,
  };

  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <View className="gap-3 px-4 pb-8 pt-2">
        <Segmented
          label="Período"
          options={CONSISTENCY_RANGE_OPTIONS}
          value={range}
          onChange={setRange}
        />

        {query.isLoading ? <LoadingState label="Carregando a constância…" /> : null}
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : null}

        {report ? (
          <>
            <View className={fontScale > 1.2 ? 'gap-2' : 'flex-row gap-2'}>
              {consistencyStats(report).map((s) => (
                <View
                  key={s.label}
                  style={fontScale > 1.2 ? undefined : { flexBasis: 0 }}
                  className={`grow shrink gap-0.5 ${surface.card} px-2.5 py-3`}
                >
                  <View className="flex-row items-center gap-1">
                    <Text className="font-display text-[22px] leading-[28px] text-foreground">
                      {s.value}
                    </Text>
                    {s.fire ? <Icon name="flame" size={18} color={colors.warning} /> : null}
                  </View>
                  <Text className="text-[13px] text-muted-foreground">{s.label}</Text>
                </View>
              ))}
            </View>

            <View className={`gap-3 ${surface.card} p-4`}>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="flex-1 font-sans-bold text-[15px] text-foreground">
                  {consistencyGridTitle(report)}
                </Text>
                {report.range !== 'year' ? (
                  <View className="flex-row items-center gap-1" accessibilityElementsHidden>
                    {[0, 1, 2, 3, 4].map((l) => (
                      <View
                        key={l}
                        style={[{ width: 10, height: 10, borderRadius: 5 }, heatColor(l)]}
                      />
                    ))}
                    <Text className="ml-0.5 text-[11px] text-muted-foreground">0 a 4</Text>
                  </View>
                ) : null}
              </View>
              <Grid report={report} />
              <Text className="text-[11px] text-muted-foreground">
                {consistencyGridCaption(report)}
              </Text>
            </View>

            <View className={`gap-2.5 ${surface.card} p-4`}>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="font-sans-bold text-[15px] text-foreground">Por área</Text>
                <Text className="text-[13px] text-muted-foreground">dias na meta</Text>
              </View>
              {consistencyAreaRows(report).map((row) => (
                <View key={row.area} className="min-h-5 flex-row items-center gap-2.5">
                  <Icon name={row.icon} size={16} color={areaColor[row.tone]} />
                  <Text className="w-[35%] font-sans-semibold text-[13px] text-foreground">
                    {row.label}
                  </Text>
                  <View className="flex-1">
                    <ProgressBar percent={row.percent} color={areaColor[row.tone]} />
                  </View>
                  <Text className="min-w-[58px] text-right text-[13px] text-muted-foreground">
                    {row.text}
                  </Text>
                </View>
              ))}
              <Text className="border-t border-border pt-2.5 text-[13px] text-muted-foreground">
                {consistencyTip(report)}
              </Text>
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

function Grid({ report }: { report: ConsistencyReport }) {
  if (report.range === 'year') {
    const months = consistencyYearMonths(report);
    return (
      <View
        accessible
        accessibilityLabel={months.map((m) => `${m.name}: ${m.percent}%`).join(', ')}
        className="h-[150px] flex-row items-end gap-1.5"
      >
        {months.map((m) => (
          <View key={m.key} className="h-full flex-1 items-center justify-end gap-1">
            <Text className="text-[10px] text-muted-foreground">{m.percent}</Text>
            <View
              style={{
                width: '100%',
                height: `${Math.max(4, m.percent * 0.75)}%`,
                borderRadius: 4,
                backgroundColor: colors.primary,
                opacity: m.current ? 1 : 0.45,
              }}
            />
            <Text className="text-[11px] text-muted-foreground">{m.label}</Text>
          </View>
        ))}
      </View>
    );
  }

  const weeks = consistencyWeeks(report);
  const active = report.days.filter((d) => d.count > 0).length;
  const label = `${active} de ${report.days.length} dias ativos entre ${shortDay(report.from)} e ${shortDay(report.to)}`;

  if (report.range === 'quarter') {
    // Cada coluna é uma semana; as linhas são os dias, de segunda a domingo.
    return (
      <View accessibilityRole="summary" accessibilityLabel={label} className="flex-row gap-1">
        {weeks.map(({ cells: week, label: weekLabel }) => (
          <View
            key={week[0]!.date}
            accessible
            accessibilityLabel={weekLabel}
            className="flex-1 gap-1"
          >
            {week.map((c) => (
              <Cell key={c.date} cell={c} height={14} />
            ))}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View className="gap-1">
      <View className="flex-row gap-1" accessibilityElementsHidden>
        {CONSISTENCY_WEEKDAY_LABELS.map((l, i) => (
          <Text key={i} className="flex-1 text-center text-[11px] text-muted-foreground">
            {l}
          </Text>
        ))}
      </View>
      <View accessibilityRole="summary" accessibilityLabel={label} className="gap-1">
        {weeks.map(({ cells: week, label: weekLabel }) => (
          <View
            key={week[0]!.date}
            accessible
            accessibilityLabel={weekLabel}
            className="flex-row gap-1"
          >
            {week.map((c) => (
              <Cell key={c.date} cell={c} showDay />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function Cell({
  cell,
  showDay = false,
  height = 32,
}: {
  cell: ConsistencyCell;
  showDay?: boolean;
  height?: number;
}) {
  const { fontScale } = useWindowDimensions();
  const minHeight = showDay ? Math.max(height, Math.ceil(20 * fontScale) + 10) : height;
  if (cell.kind === 'outside') return <View style={{ flex: 1, minHeight }} />;
  const future = cell.kind === 'future';
  const ink = cell.level >= 3 ? colors.primaryForeground : colors.foreground;
  return (
    <View style={{ flex: 1, minHeight }} className="items-center justify-center gap-0.5">
      <View
        className="absolute inset-0 rounded-[6px]"
        style={future ? { borderWidth: 1, borderColor: colors.border } : heatColor(cell.level)}
      />
      {showDay ? (
        <Text style={{ fontSize: 12, fontFamily: 'Manrope_700Bold', color: ink }}>{cell.day}</Text>
      ) : null}
      {!future && cell.level > 0 ? (
        <View className="flex-row gap-px">
          {Array.from({ length: cell.level }, (_, i) => (
            <View
              key={i}
              style={{ width: showDay ? 3 : 2, height: 3, borderRadius: 2, backgroundColor: ink }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
