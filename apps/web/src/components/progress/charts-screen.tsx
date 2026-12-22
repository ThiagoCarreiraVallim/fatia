'use client';

import { surface } from '@fatia/design';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CHART_KINDS,
  CHART_NOTES,
  CHART_RANGES,
  chartSelection,
  STRENGTH_METRICS,
  chartCardView,
  hasChartSeries,
  describeSeries,
  formatDecimal,
  progressApi,
  shortDayOf,
  workoutApi,
  type Exercise,
  type StrengthChartMetric,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { useUnitPrefs } from '@/components/you/use-unit-prefs';
import { BodyLogSheet } from './body-log-sheet';
import { ExercisePickerDrawer } from './exercise-picker-drawer';
import { MiniBars, Sparkline, ToneBadge } from './progress-ui';

/**
 * Gráficos (prancha Al-G6, #382): Peso, Passos, Força e Cardio no mesmo cartão, com o
 * período, o resumo de três números e de onde o dado vem.
 */
export function ChartsScreen() {
  const { loadUnit } = useUnitPrefs();
  const params = useSearchParams();
  const { range, kind } = chartSelection(params.get('kind'), params.get('days'));
  const days = Number(range);

  function chooseChart(key: 'kind' | 'days', value: string) {
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(null, '', url);
  }
  const [metric, setMetric] = useState<StrengthChartMetric>('max_weight');
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [nowMs] = useState(() => Date.now());

  const weight = useQuery({
    queryKey: ['progress', 'weight', days],
    queryFn: () => progressApi.weight(days),
    enabled: kind === 'weight',
  });
  const steps = useQuery({
    queryKey: ['progress', 'steps', days],
    queryFn: () => progressApi.steps(days),
    enabled: kind === 'steps',
  });
  const records = useQuery({
    queryKey: ['workout', 'records', 'overview'],
    queryFn: () => workoutApi.recordsOverview(),
    enabled: kind === 'strength',
  });
  // Sem escolha, o exercício de força de maior carga: o gráfico não nasce vazio.
  const auto = useMemo(() => {
    const top = records.data?.records
      .filter((r) => r.type === 'strength')
      .sort((a, b) => (b.estimated1RM ?? 0) - (a.estimated1RM ?? 0))[0];
    return top ? { id: top.exerciseId, name: top.exerciseName } : null;
  }, [records.data]);
  const exercise = picked ? { id: picked.id, name: picked.name } : auto;
  const strength = useQuery({
    queryKey: ['progress', 'strength', exercise?.id, days, metric],
    queryFn: () => progressApi.strength(exercise!.id, days, metric),
    enabled: kind === 'strength' && !!exercise,
  });
  const cardio = useQuery({
    queryKey: ['progress', 'cardio', 'all', days, 'duration'],
    queryFn: () => progressApi.cardio(null, days, 'duration'),
    enabled: kind === 'cardio',
  });

  const view = chartCardView(
    kind,
    { weight: weight.data, steps: steps.data, strength: strength.data, cardio: cardio.data },
    { loadUnit, metric },
  );
  const status = {
    weight: {
      loading: weight.isLoading,
      error: weight.isError,
      retry: () => void weight.refetch(),
    },
    steps: { loading: steps.isLoading, error: steps.isError, retry: () => void steps.refetch() },
    strength: {
      loading: records.isLoading || strength.isLoading,
      error: records.isError || strength.isError,
      retry: () => void (records.isError ? records.refetch() : strength.refetch()),
    },
    cardio: {
      loading: cardio.isLoading,
      error: cardio.isError,
      retry: () => void cardio.refetch(),
    },
  }[kind];

  const hasSeries = hasChartSeries(view);
  const from = shortDayOf(new Date(nowMs - days * 86_400_000).toISOString());

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      <Segmented
        label="Período"
        options={CHART_RANGES.map((r) => ({ value: String(r.value), label: r.label }))}
        value={range}
        onChange={(next) => chooseChart('days', next)}
      />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.65rem),1fr))] gap-1.5">
        {CHART_KINDS.map((k) => (
          <Chip
            key={k.value}
            selected={kind === k.value}
            // O `.chip.lime` da prancha: o tipo escolhido é o verde da marca.
            tone={kind === k.value ? 'primary' : 'default'}
            onClick={() => chooseChart('kind', k.value)}
            className="min-h-11 flex-wrap justify-center gap-1 whitespace-normal px-1.5 py-1"
          >
            <Icon name={k.icon as 'scale'} size={16} />
            {k.label}
          </Chip>
        ))}
      </div>

      <section className={`flex flex-col gap-2.5 ${surface.card} p-4`} aria-label={view.label}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[15px] text-muted-foreground">{view.label}</span>
          {kind === 'strength' && (
            <Chip
              className="h-auto min-h-11 max-w-full whitespace-normal text-[13px]"
              onClick={() => setPickerOpen(true)}
              aria-label={`Exercício: ${exercise?.name ?? 'escolher'}`}
            >
              <Icon name="search" size={16} />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {exercise?.name ?? 'Escolher'}
              </span>
            </Chip>
          )}
        </div>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-display text-[32px] font-bold leading-none tracking-tight tabular-nums">
            {view.big}
          </span>
          {view.delta && <ToneBadge tone={view.deltaTone}>{view.delta}</ToneBadge>}
        </div>

        {status.error ? (
          <ErrorState message="Não deu para carregar o gráfico." onRetry={status.retry} />
        ) : status.loading ? (
          <Skeleton className="h-[150px] rounded-field" />
        ) : !hasSeries ? null : view.bars ? (
          <MiniBars
            values={view.bars}
            height={150}
            gap="gap-1.5"
            colorClass={kind === 'steps' ? 'bg-steps' : 'bg-danger'}
          />
        ) : (
          <Sparkline values={view.line ?? []} height={150} />
        )}
        {/* As linhas e barras são desenho (aria-hidden): o leitor de tela ouve o resumo. */}
        <p className="sr-only">
          {describeSeries({
            name: view.label,
            labels: [],
            values: view.line ?? view.bars ?? [],
            format: (v) => formatDecimal(v),
          })}
        </p>
        {hasSeries && !status.error && (
          <div className="flex justify-between text-[12px] text-muted-foreground">
            <span>{from}</span>
            <span>hoje</span>
          </div>
        )}
      </section>

      {kind === 'strength' && (
        <Segmented label="Métrica" options={STRENGTH_METRICS} value={metric} onChange={setMetric} />
      )}

      {view.summary.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.75rem),1fr))] gap-2">
          {view.summary.map((x) => (
            <div key={x.label} className={`flex flex-col gap-0.5 ${surface.card} px-3.5 py-3`}>
              <b className="[overflow-wrap:anywhere] text-[17px] tabular-nums">{x.value}</b>
              <span className="text-[12px] text-muted-foreground">{x.label}</span>
            </div>
          ))}
        </div>
      )}

      <p className="px-1 text-[13px] text-muted-foreground">{CHART_NOTES[kind]}</p>

      {/* A prancha não tem o botão; sem ele, corrigir um peso daqui pedia voltar ao Hoje. */}
      {(kind === 'weight' || kind === 'steps') && (
        <Button variant={hasSeries ? 'outline' : 'default'} onClick={() => setLogOpen(true)}>
          {kind === 'weight' ? 'Registrar peso' : 'Registrar passos'}
        </Button>
      )}

      <ExercisePickerDrawer
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(e) => {
          setPicked(e);
          setPickerOpen(false);
        }}
        filter="strength"
      />
      <BodyLogSheet
        open={logOpen}
        onClose={() => setLogOpen(false)}
        initialKind={kind === 'steps' ? 'steps' : 'weight'}
      />
    </div>
  );
}
