'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentKeys,
  assessmentsApi,
  compareDiffLabel,
  defaultComparePair,
  formatMeasure,
  measureSeries,
  type Assessment,
  type AssessmentComparison,
} from '@fatia/api-client';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { MeasureChart } from './measure-chart';

/**
 * Comparar duas datas (prancha Al-G4, #383): escolher A e B entre as
 * avaliações, a tabela medida, A, B e diferença, o gráfico da medida tocada e
 * "Baixar PDF da comparação" (link de 10 minutos, nunca guardado).
 */
export function CompareScreen() {
  const list = useQuery({ queryKey: assessmentKeys.list(), queryFn: () => assessmentsApi.list() });
  const items = list.data?.assessments ?? [];
  const [picked, setPicked] = useState<{ a: string; b: string } | null>(null);
  const pair = picked ?? defaultComparePair(items);

  const cmp = useQuery({
    queryKey: assessmentKeys.compare(pair?.a ?? '', pair?.b ?? ''),
    queryFn: () => assessmentsApi.compare(pair!.a, pair!.b),
    enabled: !!pair && pair.a !== pair.b,
  });

  const pdf = useMutation({
    mutationFn: async () => {
      // A janela abre no toque, antes do `await`: senão o navegador bloqueia o pop-up.
      const w = window.open('', '_blank');
      const { url } = await assessmentsApi.comparePdf(pair!.a, pair!.b);
      if (w) w.location.href = url;
      else window.location.href = url;
    },
  });

  if (list.isLoading) return <Skeleton className="mx-4 mt-2 h-[360px] rounded-card" />;
  if (list.isError) {
    return (
      <ErrorState
        className="mx-4 mt-2"
        message="Não deu para carregar as avaliações."
        onRetry={() => void list.refetch()}
      />
    );
  }
  if (!pair) {
    return (
      <EmptyState
        className="mx-4 mt-2"
        dsIcon="layers"
        title="Faça duas avaliações para comparar"
        description="A comparação põe duas datas suas lado a lado, medida por medida."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      <div className="grid grid-cols-2 gap-2">
        <DatePick
          label="A"
          items={items}
          value={pair.a}
          other={pair.b}
          onChange={(a) => setPicked({ a, b: pair.b })}
        />
        <DatePick
          label="B"
          items={items}
          value={pair.b}
          other={pair.a}
          onChange={(b) => setPicked({ a: pair.a, b })}
        />
      </div>

      {cmp.isLoading && <Skeleton className="h-[280px] rounded-card" />}
      {cmp.isError && (
        <ErrorState message="Não deu para comparar." onRetry={() => void cmp.refetch()} />
      )}
      {cmp.data && <CompareTable cmp={cmp.data} items={items} />}

      {pdf.isError && <Banner tone="danger" title="Não deu para gerar o PDF. Tente de novo." />}
      <Button
        variant="outline"
        size="lg"
        full
        disabled={!cmp.data || pdf.isPending}
        onClick={() => pdf.mutate()}
      >
        <Icon name="download" size={16} />
        {pdf.isPending ? 'Gerando...' : 'Baixar PDF da comparação'}
      </Button>
      <p className="text-center text-[12px] text-muted-foreground">
        O PDF é feito na hora e o link vale 10 minutos. Nada fica guardado.
      </p>
    </div>
  );
}

function DatePick({
  label,
  items,
  value,
  other,
  onChange,
}: {
  label: string;
  items: Assessment[];
  value: string;
  other: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5 rounded-card bg-card p-3">
      <span className="text-[12px] font-bold text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 rounded-field bg-muted px-2 text-[15px] font-semibold text-foreground"
      >
        {items.map((a) => (
          <option key={a.id} value={a.id} disabled={a.id === other}>
            {assessmentDay(a.takenOn)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A tabela da comparação e o gráfico da medida escolhida, das duas pontas da web e do painel. */
export function CompareTable({ cmp, items }: { cmp: AssessmentComparison; items: Assessment[] }) {
  const [key, setKey] = useState<string | null>(null);
  const current = cmp.rows.find((r) => r.key === key) ?? cmp.rows[0];
  const series = useMemo(
    () => (current ? measureSeries(items, current.key) : []),
    [items, current],
  );

  if (cmp.rows.length === 0) {
    return <EmptyState title="Nenhuma medida nas duas datas" />;
  }
  return (
    <>
      <section className="overflow-hidden rounded-card bg-card">
        <div className="grid grid-cols-[minmax(0,1.4fr)_1fr_1fr_1fr] gap-2 border-b border-border px-4 py-2.5 text-[12px] font-bold text-muted-foreground">
          <span>Medida</span>
          <span>{assessmentDay(cmp.a.takenOn)}</span>
          <span>{assessmentDay(cmp.b.takenOn)}</span>
          <span>Diferença</span>
        </div>
        <ul>
          {cmp.rows.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => setKey(r.key)}
                aria-pressed={current?.key === r.key}
                className={cn(
                  'grid min-h-11 w-full grid-cols-[minmax(0,1.4fr)_1fr_1fr_1fr] items-center gap-2 border-b border-border/60 px-4 py-2 text-left text-[14px] last:border-0',
                  current?.key === r.key && 'bg-[hsl(var(--primary)/0.08)]',
                )}
              >
                <span className="truncate font-semibold">{r.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {r.a === null ? '—' : `${formatMeasure(r.a)} ${r.unit}`}
                </span>
                <span className="tabular-nums">
                  {r.b === null ? '—' : `${formatMeasure(r.b)} ${r.unit}`}
                </span>
                <span className="tabular-nums font-bold">{compareDiffLabel(r)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {current && (
        <section className="rounded-card bg-card p-4">
          <h2 className="font-bold">{current.label}</h2>
          <p className="text-[12px] text-muted-foreground">
            Todas as suas avaliações com esta medida. Toque noutra linha para trocar.
          </p>
          <MeasureChart
            className="mt-2"
            points={series}
            unit={current.unit}
            marked={[cmp.a.id, cmp.b.id]}
          />
        </section>
      )}
    </>
  );
}
