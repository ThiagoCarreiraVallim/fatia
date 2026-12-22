'use client';

import { surface } from '@fatia/design';
import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentKeys,
  assessmentsApi,
  compareDiffShort,
  formatMeasure,
  measureSeries,
  type Assessment,
  type AssessmentComparison,
} from '@fatia/api-client';
import { TopBarActions } from '@/components/layout/app-top-bar';
import { headerButtonClass } from '@/components/layout/tab-header';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { MeasureBars } from './measure-chart';

/**
 * Comparar (prancha Al-G4, #383): a data A nos chips (a B é sempre a mais
 * recente), a tabela medida, A, B e a diferença, o gráfico da medida tocada e
 * "Baixar PDF da comparação" (link de 10 minutos, nunca guardado), no topo e
 * embaixo.
 */
export function CompareScreen() {
  const list = useQuery({ queryKey: assessmentKeys.list(), queryFn: () => assessmentsApi.list() });
  const items = list.data?.assessments ?? [];
  const latest = items[0];
  const older = items.slice(1);
  const [fromId, setFromId] = useState<string | null>(null);
  const a = older.find((x) => x.id === fromId) ?? older[0];
  const pair = latest && a ? { a: a.id, b: latest.id } : null;

  const cmp = useQuery({
    queryKey: assessmentKeys.compare(pair?.a ?? '', pair?.b ?? ''),
    queryFn: () => assessmentsApi.compare(pair!.a, pair!.b),
    enabled: !!pair,
  });

  const pdf = useMutation({
    mutationFn: async () => {
      // A janela abre no toque, antes do `await`: senão o navegador bloqueia o pop-up.
      const w = window.open('', '_blank');
      const { url } = await assessmentsApi.comparePdf(pair!.a, pair!.b);
      if (w) w.location.assign(url);
      else window.location.assign(url);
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
  if (!pair || !latest) {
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
      <TopBarActions>
        <button
          type="button"
          aria-label="Baixar PDF da comparação"
          disabled={!cmp.data || pdf.isPending}
          onClick={() => pdf.mutate()}
          className={cn(headerButtonClass(), 'disabled:opacity-40')}
        >
          <Icon name="download" />
        </button>
      </TopBarActions>

      <div
        role="radiogroup"
        aria-label="Comparar com"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]"
      >
        {older.map((x) => {
          const on = x.id === a!.id;
          return (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setFromId(x.id)}
              className={cn(
                'flex min-h-11 py-1 shrink-0 items-center gap-1.5 rounded-chip px-3.5 text-[15px] font-semibold',
                on ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground',
              )}
            >
              <Icon name="cal" size={16} />
              {on
                ? `${assessmentDay(x.takenOn)} → ${assessmentDay(latest.takenOn)}`
                : assessmentDay(x.takenOn)}
            </button>
          );
        })}
      </div>

      {cmp.isLoading && <Skeleton className="h-[280px] rounded-card" />}
      {cmp.isError && (
        <ErrorState message="Não deu para comparar." onRetry={() => void cmp.refetch()} />
      )}
      {cmp.data && <CompareTable cmp={cmp.data} items={items} />}

      {pdf.isError && <Banner tone="danger" title="Não deu para gerar o PDF. Tente de novo." />}
      <Button
        variant="secondary"
        size="xl"
        full
        disabled={!cmp.data || pdf.isPending}
        onClick={() => pdf.mutate()}
      >
        <Icon name="download" size={18} />
        {pdf.isPending ? 'Gerando...' : 'Baixar PDF da comparação'}
      </Button>
      <p className="text-center text-[12px] text-muted-foreground">
        O PDF é feito na hora e o link vale 10 minutos. Nada fica guardado.
      </p>
    </div>
  );
}

/** A tabela da comparação e o gráfico da medida tocada (Al-G4 e a ficha, Pn-05b). */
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
      <section className={`overflow-hidden ${surface.card}`}>
        <div className="grid grid-cols-3 gap-2 px-4 py-3 text-[13px] font-semibold text-muted-foreground">
          <span>{assessmentDay(cmp.a.takenOn)}</span>
          <span>{assessmentDay(cmp.b.takenOn)}</span>
          <span>Variação</span>
        </div>
        <ul aria-label={`${assessmentDay(cmp.a.takenOn)} e ${assessmentDay(cmp.b.takenOn)}`}>
          {cmp.rows.map((r) => {
            return (
              <li key={r.key} className="border-t border-border">
                <button
                  type="button"
                  onClick={() => setKey(r.key)}
                  aria-pressed={current?.key === r.key}
                  aria-label={`${r.label}: ${r.a === null ? 'sem' : formatMeasure(r.a)} para ${r.b === null ? 'sem' : formatMeasure(r.b)} ${r.unit}, ${compareDiffShort(r)}`}
                  className={cn(
                    'grid w-full grid-cols-3 items-baseline gap-x-2 gap-y-1.5 px-4 py-3 text-left tabular-nums [overflow-wrap:anywhere]',
                    current?.key === r.key && 'bg-muted',
                  )}
                >
                  <span className="col-span-3 flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold">
                      {r.label}
                      <span className="ml-1 text-[13px] font-normal text-muted-foreground">
                        {r.unit}
                      </span>
                    </span>
                    {current?.key === r.key && (
                      <Icon name="check" size={16} className="shrink-0 text-primary-text" />
                    )}
                  </span>
                  <span className="text-[15px] text-muted-foreground">
                    {r.a === null ? '—' : formatMeasure(r.a)}
                  </span>
                  <span className="text-[16px] font-bold">
                    {r.b === null ? '—' : formatMeasure(r.b)}
                  </span>
                  <span className="text-[15px] font-semibold">{compareDiffShort(r)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {current && (
        <section className={`${surface.card} p-4`}>
          <div className="flex flex-wrap items-baseline justify-between">
            <h2 className="font-bold">{`${current.label} · ${current.unit}`}</h2>
            <span className="text-[13px] text-muted-foreground">
              {`${series.length} ${series.length === 1 ? 'avaliação' : 'avaliações'}`}
            </span>
          </div>
          <MeasureBars className="mt-3" points={series} unit={current.unit} />
        </section>
      )}
    </>
  );
}
