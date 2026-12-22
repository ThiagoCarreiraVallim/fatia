'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  OVERVIEW_RANGES,
  chartDestination,
  overviewRange,
  type ChartKind,
  achievementTally,
  assessmentKeys,
  assessmentsApi,
  averagePace,
  bucketize,
  formatDecimal,
  formatInteger,
  formatMeasure,
  formatPace,
  progressApi,
  signedDelta,
  signedPercent,
  strengthRecordCount,
  strengthTrend,
  workoutApi,
} from '@fatia/api-client';
import { surface, type IconName } from '@fatia/design';
import { Icon } from '@/components/ui/icon';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import { HeatCell, MiniBars, Sparkline, ToneBadge } from './progress-ui';

/**
 * Progresso (prancha Al-G1, #382): o peso com os três mini gráficos, a constância dos
 * últimos 14 dias e os atalhos para % de gordura, recordes e conquistas.
 */
export function ProgressScreen() {
  const range = overviewRange(useSearchParams().get('days'));

  function chooseRange(next: string) {
    const url = new URL(window.location.href);
    if (next === '30') url.searchParams.delete('days');
    else url.searchParams.set('days', next);
    window.history.replaceState(null, '', url);
  }

  const days = Number(range);

  const assessments = useQuery({
    queryKey: assessmentKeys.list(),
    queryFn: () => assessmentsApi.list(),
  });
  const requests = useQuery({
    queryKey: assessmentKeys.requests(),
    queryFn: () => assessmentsApi.requests(),
  });
  const fat =
    assessments.data?.assessments.find((a) => a.bodyFatPercent !== null)?.bodyFatPercent ?? null;
  const pendingRequests = requests.data?.length ?? 0;
  const weight = useQuery({
    queryKey: ['progress', 'weight', days],
    queryFn: () => progressApi.weight(days),
  });
  const steps = useQuery({
    queryKey: ['progress', 'steps', days],
    queryFn: () => progressApi.steps(days),
  });
  const volume = useQuery({
    queryKey: ['progress', 'volume', days],
    queryFn: () => progressApi.volume(days),
  });
  const cardio = useQuery({
    queryKey: ['progress', 'cardio', 'all', days, 'pace'],
    queryFn: () => progressApi.cardio(null, days, 'pace'),
  });
  const consistency = useQuery({
    queryKey: ['progress', 'consistency', 'month'],
    queryFn: () => progressApi.consistency('month'),
  });
  const records = useQuery({
    queryKey: ['workout', 'records', 'overview'],
    queryFn: () => workoutApi.recordsOverview(),
  });
  const achievements = useQuery({
    queryKey: ['achievements', 'list'],
    // O GET só lê; a reavaliação (POST, idempotente) grava o que já vale, como no Hoje.
    queryFn: async () => {
      await progressApi.refreshAchievements();
      return progressApi.listAchievements();
    },
  });

  const w = weight.data;
  const weightValues = w?.points.map((p) => p.weightKg) ?? [];
  const current = w?.currentWeightKg ?? null;

  const stepValues = steps.data?.points.map((p) => p.steps) ?? [];
  // Volume por treino: a semana de hoje, pela metade, não vira queda.
  const strength = strengthTrend(volume.data?.weeks ?? []);
  const pace = cardio.data ? averagePace(cardio.data) : null;
  const paceValues = (cardio.data?.points ?? [])
    .map((p) => p.paceSecondsPerKm)
    .filter((v): v is number => v !== null)
    // Ritmo menor é melhor: invertido, a linha sobe quando melhora.
    .map((v) => -v);

  const minis: {
    kind: ChartKind;
    label: string;
    icon: IconName;
    iconClass: string;
    value: string;
    unit: string;
    chart: React.ReactNode;
  }[] = [
    {
      kind: 'steps',
      label: 'Passos',
      icon: 'steps',
      iconClass: 'text-steps',
      value: steps.data && stepValues.length ? formatInteger(steps.data.averageDaily) : '—',
      unit: '',
      chart: <MiniBars values={bucketize(stepValues, 7)} height={22} colorClass="bg-steps" />,
    },
    {
      kind: 'strength',
      label: 'Força',
      icon: 'dumbbell',
      iconClass: 'text-primary',
      value: strength.percent === null ? '—' : signedPercent(strength.percent),
      unit: '',
      chart: <Sparkline values={strength.values} height={22} fill={false} />,
    },
    {
      kind: 'cardio',
      label: 'Cardio',
      icon: 'heart',
      iconClass: 'text-danger',
      value: formatPace(pace),
      unit: pace === null ? '' : ' /km',
      chart: <Sparkline values={paceValues} height={22} fill={false} colorClass="text-danger" />,
    },
  ];

  const report = consistency.data;
  const last14 = report?.days.slice(-14) ?? [];
  const tally = achievements.data ? achievementTally(achievements.data) : null;
  const recordCount = records.data ? strengthRecordCount(records.data) : null;

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      <Segmented
        label="Período"
        options={OVERVIEW_RANGES.map((r) => ({ value: String(r.value), label: r.label }))}
        value={range}
        onChange={chooseRange}
      />

      <section className={`flex flex-col gap-3 ${surface.card} p-4`}>
        <Link
          href={chartDestination('weight', range)}
          className="flex flex-col gap-1"
          aria-label={`Peso: ${current === null ? 'sem registro' : `${formatDecimal(current)} kg`}. Ver gráfico`}
        >
          <div className="flex flex-wrap items-center justify-between">
            <span className="text-[15px] text-muted-foreground">Peso</span>
            {w && weightValues.length >= 2 && (
              <ToneBadge tone="mute">{signedDelta(w.totalDeltaKg, 'kg')}</ToneBadge>
            )}
          </div>
          <span className="font-display text-[40px] font-bold leading-none tracking-tight tabular-nums">
            {current === null ? '—' : formatDecimal(current)}
            <span className="ml-1 text-base font-semibold text-muted-foreground">kg</span>
          </span>
          {weightValues.length >= 2 ? <Sparkline values={weightValues} height={96} /> : null}
        </Link>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.75rem),1fr))] gap-2">
          {minis.map((m) => (
            <Link
              key={m.label}
              href={chartDestination(m.kind, range)}
              className={`flex min-w-0 flex-col gap-0.5 ${surface.icon} px-2.5 pb-2 pt-2.5`}
            >
              <span className="flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground">
                <Icon name={m.icon} size={16} className={m.iconClass} />
                {m.label}
              </span>
              <b className="[overflow-wrap:anywhere] text-base tabular-nums">
                {m.value}
                <span className="text-[11px] font-semibold text-muted-foreground">{m.unit}</span>
              </b>
              {m.chart}
            </Link>
          ))}
        </div>

        <Link
          href={chartDestination('weight', range)}
          className="flex min-h-11 items-center justify-between pt-3 shadow-[inset_0_1px_0_hsl(var(--border))]"
        >
          <span className="text-sm font-bold">Ver todos os gráficos</span>
          <Icon name="chevR" size={16} className="text-faint" />
        </Link>
      </section>

      <Link href="/progress/consistency" className={`flex flex-col gap-3 ${surface.card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[15px] text-muted-foreground">
            Constância{' '}
            {report && (
              <span className="text-warning">
                · {report.streak.periodos}{' '}
                {report.streak.periodos === 1 ? 'dia seguido' : 'dias seguidos'}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1">
            <span className="text-sm font-bold tabular-nums">
              {report ? `${report.activeDays}/${report.totalDays} dias` : '—'}
            </span>
            <Icon name="chevR" size={16} className="text-faint" />
          </span>
        </div>
        <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
          {last14.map((d) => (
            <HeatCell key={d.date} level={d.count} className="aspect-square" />
          ))}
        </div>
      </Link>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.75rem),1fr))] gap-2">
        {/* % de gordura da avaliação física mais recente (Al-G2, #383); o número no canto são
            os pedidos da equipe em aberto. */}
        <SmallCard
          href="/progress/assessments"
          icon="ruler"
          iconClass="text-steps"
          value={fat === null ? '—' : `${formatMeasure(fat)}%`}
          label="gordura"
          badge={pendingRequests || null}
        />
        <SmallCard
          href="/progress/records"
          icon="trophy"
          iconClass="text-steps"
          value={recordCount === null ? '—' : String(recordCount)}
          label="recordes"
        />
        <SmallCard
          href="/progress/achievements"
          icon="medal"
          iconClass="text-primary"
          value={tally ? `${tally.got}/${tally.total}` : '—'}
          label="conquistas"
        />
      </div>
    </div>
  );
}

function SmallCard({
  href,
  icon,
  iconClass,
  value,
  label,
  badge = null,
}: {
  href?: string;
  icon: IconName;
  iconClass: string;
  value: string;
  label: string;
  /** Pedidos em aberto (Al-G1: o "1" no canto da gordura). */
  badge?: number | null;
}) {
  const body = (
    <>
      <span className="flex items-start justify-between">
        <Icon name={icon} className={iconClass} />
        {badge ? (
          <span
            aria-label={`${badge} ${badge === 1 ? 'avaliação pedida' : 'avaliações pedidas'}`}
            className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[hsl(var(--warning)/0.2)] px-1.5 text-[12px] font-bold text-warning"
          >
            {badge}
          </span>
        ) : null}
      </span>
      <span className="font-display text-[22px] font-bold leading-tight tabular-nums">{value}</span>
      <span className="text-[13px] text-muted-foreground">{label}</span>
    </>
  );
  const cls = cn(surface.card, 'flex min-w-0 flex-col gap-1 p-3.5 [overflow-wrap:anywhere]');
  return href ? (
    <Link
      href={href}
      className={cls}
      aria-label={`${value} ${label}${badge ? `, ${badge} ${badge === 1 ? 'avaliação pedida' : 'avaliações pedidas'}` : ''}`}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
