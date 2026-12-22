'use client';

import { surface } from '@fatia/design';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_FIELDS,
  ASSESSMENT_SECTIONS,
  ApiError,
  SECTION_LABEL,
  assessmentDay,
  assessmentKeys,
  assessmentsApi,
  authorLine,
  formatMeasure,
  type Assessment,
} from '@fatia/api-client';
import { useTopBarTitle } from '@/components/layout/app-top-bar';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Uma avaliação (#383): todas as medidas por seção. A que a equipe registrou
 * junto chega aqui pelo "Para fazer" e só entra no histórico com "Confirmar".
 */
export function AssessmentDetail({ id }: { id: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const q = useQuery({ queryKey: assessmentKeys.one(id), queryFn: () => assessmentsApi.get(id) });
  useTopBarTitle(q.data ? `Avaliação de ${assessmentDay(q.data.takenOn)}` : null);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: assessmentKeys.all });
    await qc.invalidateQueries({ queryKey: ['progress'] });
    await qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const confirm = useMutation({
    mutationFn: () => assessmentsApi.confirm(id),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => assessmentsApi.remove(id),
    onSuccess: async () => {
      await refresh();
      router.replace('/progress/assessments');
    },
  });

  if (q.isLoading) return <Skeleton className="mx-4 mt-2 h-[320px] rounded-card" />;
  if (q.isError) {
    const gone = q.error instanceof ApiError && q.error.isNotFound;
    return gone ? (
      <EmptyState className="mx-4 mt-2" title="Avaliação não encontrada" />
    ) : (
      <ErrorState
        className="mx-4 mt-2"
        message="Não deu para abrir a avaliação."
        onRetry={() => void q.refetch()}
      />
    );
  }
  const a = q.data!;
  const who = a.authorName?.trim().split(/\s+/)[0] ?? 'A equipe';

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      {!a.confirmed && (
        <Banner tone="info" title={`${who} registrou esta avaliação com você`} action={null}>
          Confira os valores. Ela só entra no seu histórico, no peso e na comparação quando você
          confirmar.
        </Banner>
      )}
      <p className="text-[15px] font-semibold">
        {`${assessmentDay(a.takenOn)} · ${authorLine(a)}`}
        {a.requestedByName ? ` · pedida por ${a.requestedByName.split(' ')[0]}` : ''}
      </p>
      <AssessmentValues assessment={a} />
      {a.notes && (
        <section className={`${surface.card} p-4`}>
          <h2 className="text-[13px] font-semibold text-muted-foreground">Observações</h2>
          <p className="mt-1 text-[15px]">{a.notes}</p>
        </section>
      )}

      {!a.confirmed ? (
        <div className="flex flex-col gap-2">
          <Button size="xl" full disabled={confirm.isPending} onClick={() => confirm.mutate()}>
            {confirm.isPending ? 'Confirmando...' : 'Confirmar avaliação'}
          </Button>
          <Button variant="text" size="lg" full onClick={() => setDeleting(true)}>
            Descartar
          </Button>
        </div>
      ) : (
        <Button variant="danger" size="lg" full onClick={() => setDeleting(true)}>
          Apagar avaliação
        </Button>
      )}

      <ConfirmSheet
        open={deleting}
        onOpenChange={setDeleting}
        title={a.confirmed ? 'Apagar esta avaliação?' : 'Descartar esta avaliação?'}
        description={
          a.confirmed
            ? 'As medidas saem do histórico, e o peso dela sai do gráfico.'
            : 'Ela não entra no seu histórico. A equipe pode registrar de novo.'
        }
        confirmLabel={a.confirmed ? 'Apagar' : 'Descartar'}
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

/** As medidas preenchidas, seção por seção, e as métricas próprias do pedido. */
export function AssessmentValues({ assessment: a }: { assessment: Assessment }) {
  return (
    <>
      {ASSESSMENT_SECTIONS.filter((s) => a.sections.includes(s)).map((s) => (
        <section key={s} className={`${surface.card} p-4`}>
          <h2 className="mb-2 font-bold">{SECTION_LABEL[s]}</h2>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-4 gap-y-2.5">
            {ASSESSMENT_FIELDS.filter((f) => f.section === s && a.values[f.key] !== null).map(
              (f) => (
                <div key={f.key} className="flex flex-col">
                  <dt className="text-[13px] text-muted-foreground">{f.label}</dt>
                  <dd className="font-display text-[18px] font-bold tabular-nums">
                    {formatMeasure(a.values[f.key], f.key)}
                    <span className="ml-1 text-[12px] font-semibold text-muted-foreground">
                      {f.unit}
                    </span>
                  </dd>
                </div>
              ),
            )}
          </dl>
        </section>
      ))}
      {a.custom.length > 0 && (
        <section className={`${surface.card} p-4`}>
          <h2 className="mb-2 font-bold">Pedidas pela equipe</h2>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-4 gap-y-2.5">
            {a.custom.map((c) => (
              <div key={`${c.name}|${c.unit}`} className="flex flex-col">
                <dt className="text-[13px] text-muted-foreground">{c.name}</dt>
                <dd className="font-display text-[18px] font-bold tabular-nums">
                  {formatMeasure(c.value)}
                  <span className="ml-1 text-[12px] font-semibold text-muted-foreground">
                    {c.unit}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
