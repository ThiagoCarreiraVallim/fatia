'use client';

import { surface } from '@fatia/design';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  RECORDS_NOTE,
  RECORD_GROUP_FILTERS,
  recordHighlight,
  strengthRecordRows,
  workoutApi,
  type RecordGroupFilter,
} from '@fatia/api-client';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useUnitPrefs } from '@/components/you/use-unit-prefs';

/**
 * Recordes (prancha Al-G5, #382): a maior evolução do mês em % de 1RM estimado (compara
 * exercícios de cargas bem diferentes) e a lista por grupo, da maior carga para a menor.
 */
export function RecordsScreen() {
  const { loadUnit } = useUnitPrefs();
  const [group, setGroup] = useState<RecordGroupFilter>('all');
  const query = useQuery({
    queryKey: ['workout', 'records', 'overview'],
    queryFn: () => workoutApi.recordsOverview(),
  });
  const highlight = query.data ? recordHighlight(query.data, loadUnit) : null;
  const rows = query.data ? strengthRecordRows(query.data, group, loadUnit) : [];

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      {query.isError && (
        <ErrorState
          message="Não deu para carregar os recordes."
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isLoading && <Skeleton className="h-[360px] rounded-card" />}

      {highlight && (
        <section className="flex flex-col gap-2.5 rounded-card bg-primary p-4 text-primary-foreground">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[12px] font-bold uppercase">Maior evolução do mês</span>
              <span className="font-display text-[22px] font-bold leading-tight">
                {highlight.title}
              </span>
            </div>
            <span className="shrink-0 font-display text-[40px] font-bold leading-none tabular-nums">
              {highlight.percent}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="h-2 flex-1 overflow-hidden rounded-pill bg-[hsl(var(--primary-foreground)/0.18)]"
              aria-hidden
            >
              <div
                className="h-full rounded-pill bg-primary-foreground"
                style={{ width: `${highlight.barPercent}%` }}
              />
            </div>
            <span className="shrink-0 text-[13px] font-semibold tabular-nums">
              {highlight.scale}
            </span>
          </div>
        </section>
      )}

      {query.data && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {RECORD_GROUP_FILTERS.map((f) => (
              <Chip
                key={f.value}
                selected={group === f.value}
                onClick={() => setGroup(f.value)}
                className="min-h-11 grow basis-[3.75rem] justify-center whitespace-normal px-1"
              >
                {f.label}
              </Chip>
            ))}
          </div>

          <ul aria-label="Recordes" className={`flex flex-col overflow-hidden ${surface.card}`}>
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3 [&+&]:shadow-[inset_0_1px_0_hsl(var(--border))]"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center text-steps ${surface.icon}`}
                >
                  <Icon name="trophy" size={18} />
                </span>
                <div className="flex min-w-0 grow basis-[8rem] flex-col">
                  <span className="font-semibold">{r.title}</span>
                  <span className="text-[12px] text-muted-foreground">{r.subtitle}</span>
                </div>
                <b className="shrink-0 font-display text-[18px] tabular-nums">
                  {r.value}
                  <span className="ml-0.5 text-[12px] font-semibold text-muted-foreground">
                    {r.unit}
                  </span>
                </b>
              </li>
            ))}
          </ul>
          {rows.length === 0 && (
            <EmptyState
              title="Nenhum recorde aqui"
              description="Os recordes aparecem conforme você registra séries com carga."
            />
          )}

          <p className="px-1 text-[13px] text-muted-foreground">{RECORDS_NOTE}</p>
        </>
      )}
    </div>
  );
}
