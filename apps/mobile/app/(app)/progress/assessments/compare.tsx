import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentKeys,
  assessmentsApi,
  compareDiffLabel,
  defaultComparePair,
  formatMeasure,
  measureSeries,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { MeasureChart } from '@/components/progress/assessments/measure-chart';
import { Button, Chip, EmptyState, ErrorState, LoadingState, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/**
 * Comparar duas datas (prancha Al-G4, #383) — réplica de
 * `apps/web/src/components/progress/assessments/compare-screen.tsx`. O PDF
 * abre no navegador por um link de 10 minutos.
 */
export default function CompareAssessmentsScreen() {
  const list = useQuery({ queryKey: assessmentKeys.list(), queryFn: () => assessmentsApi.list() });
  const items = useMemo(() => list.data?.assessments ?? [], [list.data]);
  const [picked, setPicked] = useState<{ a: string; b: string } | null>(null);
  const [slot, setSlot] = useState<'a' | 'b'>('a');
  const [key, setKey] = useState<string | null>(null);
  const pair = picked ?? defaultComparePair(items);

  const cmp = useQuery({
    queryKey: assessmentKeys.compare(pair?.a ?? '', pair?.b ?? ''),
    queryFn: () => assessmentsApi.compare(pair!.a, pair!.b),
    enabled: !!pair && pair.a !== pair.b,
  });
  const pdf = useMutation({
    mutationFn: async () => {
      const { url } = await assessmentsApi.comparePdf(pair!.a, pair!.b);
      await Linking.openURL(url);
    },
  });
  const current = cmp.data?.rows.find((r) => r.key === key) ?? cmp.data?.rows[0];
  const series = useMemo(
    () => (current ? measureSeries(items, current.key) : []),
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
  if (!pair) {
    return (
      <Screen>
        <EmptyState
          title="Faça duas avaliações para comparar"
          description="A comparação põe duas datas suas lado a lado, medida por medida."
        />
      </Screen>
    );
  }

  const choose = (id: string) => {
    const other = slot === 'a' ? pair.b : pair.a;
    if (id === other) return;
    setPicked(slot === 'a' ? { a: id, b: pair.b } : { a: pair.a, b: id });
  };

  return (
    <Screen
      footer={
        <Button
          variant="outline"
          size="xl"
          disabled={!cmp.data}
          loading={pdf.isPending}
          onPress={() => pdf.mutate()}
        >
          <Icon name="download" size={16} color={colors.foreground} />
          <Text className="font-sans-bold text-[15px] text-foreground">
            Baixar PDF da comparação
          </Text>
        </Button>
      }
    >
      <View className="gap-3 px-4 pb-8 pt-2">
        <View className="flex-row gap-2">
          {(['a', 'b'] as const).map((s) => {
            const a = items.find((x) => x.id === pair[s]);
            return (
              <Pressable
                key={s}
                accessibilityRole="button"
                accessibilityState={{ selected: slot === s }}
                accessibilityLabel={`Data ${s.toUpperCase()}: ${a ? assessmentDay(a.takenOn) : ''}`}
                onPress={() => setSlot(s)}
                className={cn(
                  'flex-1 gap-1 rounded-card border-2 bg-card p-3',
                  slot === s ? 'border-primary' : 'border-transparent',
                )}
              >
                <Text className="font-sans-bold text-[12px] text-muted-foreground">
                  {s.toUpperCase()}
                </Text>
                <Text className="font-display text-[18px] text-foreground">
                  {a ? assessmentDay(a.takenOn) : '—'}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {items.map((a) => (
            <Chip
              key={a.id}
              label={assessmentDay(a.takenOn)}
              selected={pair[slot] === a.id}
              onPress={() => choose(a.id)}
            />
          ))}
        </View>

        {cmp.isLoading ? <LoadingState label="Comparando…" /> : null}
        {cmp.isError ? <ErrorState error={cmp.error} onRetry={() => void cmp.refetch()} /> : null}
        {cmp.data ? (
          <View className="overflow-hidden rounded-card bg-card">
            <View className="flex-row gap-2 border-b border-border px-4 py-2.5">
              <Text className="flex-[1.4] font-sans-bold text-[12px] text-muted-foreground">
                Medida
              </Text>
              <Text className="flex-1 font-sans-bold text-[12px] text-muted-foreground">
                {assessmentDay(cmp.data.a.takenOn)}
              </Text>
              <Text className="flex-1 font-sans-bold text-[12px] text-muted-foreground">
                {assessmentDay(cmp.data.b.takenOn)}
              </Text>
              <Text className="flex-1 font-sans-bold text-[12px] text-muted-foreground">Dif.</Text>
            </View>
            {cmp.data.rows.map((r) => (
              <Pressable
                key={r.key}
                accessibilityRole="button"
                accessibilityState={{ selected: current?.key === r.key }}
                onPress={() => setKey(r.key)}
                className={cn(
                  'min-h-11 flex-row items-center gap-2 border-b border-border/60 px-4 py-2',
                  current?.key === r.key && 'bg-primary/10',
                )}
              >
                <Text
                  numberOfLines={1}
                  className="flex-[1.4] font-sans-semibold text-[14px] text-foreground"
                >
                  {r.label}
                </Text>
                <Text className="flex-1 text-[13px] text-muted-foreground">
                  {r.a === null ? '—' : `${formatMeasure(r.a)} ${r.unit}`}
                </Text>
                <Text className="flex-1 text-[13px] text-foreground">
                  {r.b === null ? '—' : `${formatMeasure(r.b)} ${r.unit}`}
                </Text>
                <Text className="flex-1 font-sans-bold text-[13px] text-foreground">
                  {compareDiffLabel(r)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {current ? (
          <View className="gap-1 rounded-card bg-card p-4">
            <Text className="font-sans-bold text-[15px] text-foreground">{current.label}</Text>
            <Text className="text-[12px] text-muted-foreground">
              Todas as suas avaliações com esta medida. Toque noutra linha para trocar.
            </Text>
            <MeasureChart points={series} unit={current.unit} marked={[pair.a, pair.b]} />
          </View>
        ) : null}
        {pdf.isError ? (
          <Text className="text-[13px] font-semibold text-danger">
            Não deu para gerar o PDF. Tente de novo.
          </Text>
        ) : null}
        <Text className="text-center text-[12px] text-muted-foreground">
          O PDF é feito na hora e o link vale 10 minutos. Nada fica guardado.
        </Text>
      </View>
    </Screen>
  );
}
