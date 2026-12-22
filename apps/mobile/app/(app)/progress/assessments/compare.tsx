import { surface } from '@fatia/design';
import { haptic } from '@/theme/haptics';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentKeys,
  assessmentMonth,
  assessmentsApi,
  compareDiffShort,
  formatMeasure,
  measureSeries,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { HeaderButton } from '@/components/layout/tab-header';
import { Button, EmptyState, ErrorState, LoadingState, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/**
 * Comparar (prancha Al-G4, #383) — réplica de
 * `apps/web/src/components/progress/assessments/compare-screen.tsx`: a data A
 * nos chips (a B é a mais recente), a tabela, as barras da medida tocada e o
 * PDF por um link de 10 minutos, aberto no navegador.
 */
export default function CompareAssessmentsScreen() {
  const list = useQuery({ queryKey: assessmentKeys.list(), queryFn: () => assessmentsApi.list() });
  const items = useMemo(() => list.data?.assessments ?? [], [list.data]);
  const latest = items[0];
  const older = items.slice(1);
  const [fromId, setFromId] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const a = older.find((x) => x.id === fromId) ?? older[0];
  const pair = latest && a ? { a: a.id, b: latest.id } : null;

  const cmp = useQuery({
    queryKey: assessmentKeys.compare(pair?.a ?? '', pair?.b ?? ''),
    queryFn: () => assessmentsApi.compare(pair!.a, pair!.b),
    enabled: !!pair,
  });
  const pdf = useMutation({
    mutationFn: async () => {
      const { url } = await assessmentsApi.comparePdf(pair!.a, pair!.b);
      await Linking.openURL(url);
    },
  });
  const current = cmp.data?.rows.find((r) => r.key === key) ?? cmp.data?.rows[0];
  const series = useMemo(
    () => (current ? measureSeries(items, current.key).slice(-6) : []),
    [items, current],
  );

  if (list.isLoading) {
    return (
      <Screen>
        <LoadingState label="Carregando as avaliações…" />
      </Screen>
    );
  }
  if (list.isError) {
    return (
      <Screen>
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      </Screen>
    );
  }
  if (!pair || !latest) {
    return (
      <Screen>
        <EmptyState
          title="Faça duas avaliações para comparar"
          description="A comparação põe duas datas suas lado a lado, medida por medida."
        />
      </Screen>
    );
  }

  const values = series.map((p) => p.value);
  const max = Math.max(...values);
  const min = Math.min(...values);

  return (
    <Screen
      actions={
        <HeaderButton
          label="Baixar PDF da comparação"
          disabled={!cmp.data || pdf.isPending}
          onPress={() => pdf.mutate()}
        >
          <Icon name="download" color={colors.foreground} />
        </HeaderButton>
      }
    >
      <View className="gap-3 pb-8 pt-2">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2 px-4"
          accessibilityRole="radiogroup"
          accessibilityLabel="Comparar com"
        >
          {older.map((x) => {
            const on = x.id === a!.id;
            return (
              <Pressable
                key={x.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  if (!on) haptic('selection');
                  setFromId(x.id);
                }}
                className={cn(
                  'min-h-11 py-1 flex-row items-center gap-1.5 rounded-chip px-3.5',
                  on ? 'bg-primary' : 'bg-card',
                )}
              >
                <Icon
                  name="cal"
                  size={16}
                  color={on ? colors.primaryForeground : colors.mutedForeground}
                />
                <Text
                  className={cn(
                    'font-sans-semibold text-[15px]',
                    on ? 'text-primary-foreground' : 'text-muted-foreground',
                  )}
                >
                  {on
                    ? `${assessmentDay(x.takenOn)} → ${assessmentDay(latest.takenOn)}`
                    : assessmentDay(x.takenOn)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View className="gap-3 px-4">
          {cmp.isLoading ? <LoadingState label="Comparando…" /> : null}
          {cmp.isError ? <ErrorState error={cmp.error} onRetry={() => void cmp.refetch()} /> : null}
          {cmp.data?.rows.length === 0 ? (
            <EmptyState title="Nenhuma medida nas duas datas" />
          ) : cmp.data ? (
            <View className={`overflow-hidden ${surface.card}`}>
              <View className="flex-row items-start gap-2 px-4 py-3">
                {[
                  assessmentDay(cmp.data.a.takenOn),
                  assessmentDay(cmp.data.b.takenOn),
                  'Variação',
                ].map((label, i) => (
                  <Text
                    key={i}
                    className="flex-1 font-sans-semibold text-[13px] text-muted-foreground"
                  >
                    {label}
                  </Text>
                ))}
              </View>
              {cmp.data.rows.map((r) => {
                return (
                  <Pressable
                    key={r.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: current?.key === r.key }}
                    accessibilityLabel={`${r.label}: ${r.a === null ? 'sem' : formatMeasure(r.a)} para ${r.b === null ? 'sem' : formatMeasure(r.b)} ${r.unit}, ${compareDiffShort(r)}`}
                    onPress={() => {
                      if (current?.key !== r.key) haptic('selection');
                      setKey(r.key);
                    }}
                    className={cn(
                      'gap-1.5 border-t border-border px-4 py-3',
                      current?.key === r.key && 'bg-muted',
                    )}
                  >
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 font-sans-semibold text-[15px] text-foreground">
                        {r.label}
                        <Text className="text-[13px] text-muted-foreground">{` ${r.unit}`}</Text>
                      </Text>
                      {current?.key === r.key ? (
                        <Icon name="check" size={16} color={colors.primaryText} />
                      ) : null}
                    </View>
                    <View className="flex-row items-baseline gap-2">
                      <Text className="flex-1 text-[15px] text-muted-foreground">
                        {r.a === null ? '—' : formatMeasure(r.a)}
                      </Text>
                      <Text className="flex-1 font-sans-bold text-[16px] text-foreground">
                        {r.b === null ? '—' : formatMeasure(r.b)}
                      </Text>
                      <Text className="flex-1 font-sans-semibold text-[15px] text-foreground">
                        {compareDiffShort(r)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {current && series.length > 0 ? (
            <View className={`gap-3 ${surface.card} p-4`}>
              <View className="flex-row flex-wrap items-baseline justify-between">
                <Text className="font-sans-bold text-[15px] text-foreground">
                  {`${current.label} · ${current.unit}`}
                </Text>
                <Text className="text-[13px] text-muted-foreground">
                  {`${series.length} ${series.length === 1 ? 'avaliação' : 'avaliações'}`}
                </Text>
              </View>
              <View
                accessible
                accessibilityLabel={series
                  .map((p) => `${assessmentDay(p.takenOn)}: ${formatMeasure(p.value)}`)
                  .join(', ')}
                className="h-[120px] flex-row items-end gap-2"
              >
                {series.map((p, i) => (
                  <View
                    key={p.id}
                    className={cn(
                      'flex-1 rounded-[14px]',
                      i === series.length - 1 ? 'bg-primary' : 'bg-muted',
                    )}
                    style={{
                      height: `${40 + (max === min ? 60 : ((p.value - min) / (max - min)) * 60)}%`,
                    }}
                  />
                ))}
              </View>
              <View className="flex-row gap-2">
                {series.map((p) => (
                  <Text key={p.id} className="flex-1 text-center text-[13px] text-muted-foreground">
                    {assessmentMonth(p.takenOn)}
                  </Text>
                ))}
              </View>
            </View>
          ) : null}

          {pdf.isError ? (
            <Text className="text-[13px] font-semibold text-danger">
              Não deu para gerar o PDF. Tente de novo.
            </Text>
          ) : null}
          <Button
            variant="secondary"
            size="xl"
            loading={pdf.isPending}
            disabled={!cmp.data}
            onPress={() => pdf.mutate()}
          >
            <Icon name="download" size={18} color={colors.foreground} />
            <Text className="font-sans-bold text-[15px] text-foreground">
              Baixar PDF da comparação
            </Text>
          </Button>
          <Text className="text-center text-[12px] text-muted-foreground">
            O PDF é feito na hora e o link vale 10 minutos. Nada fica guardado.
          </Text>
        </View>
      </View>
    </Screen>
  );
}
