'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ApiError,
  REQUEST_STATUS_LABEL,
  assessmentDay,
  assessmentKeys,
  assessmentsApi,
} from '@fatia/api-client';
import { useTopBarTitle } from '@/components/layout/app-top-bar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { AssessmentForm } from './assessment-form';

/** A avaliação pedida pela equipe (prancha Al-G3b, #383), aberta pelo "Para fazer". */
export function RequestScreen({ id }: { id: string }) {
  const q = useQuery({
    queryKey: assessmentKeys.request(id),
    queryFn: () => assessmentsApi.request(id),
  });
  useTopBarTitle(q.data?.title);

  if (q.isLoading) return <Skeleton className="mx-4 mt-2 h-[360px] rounded-card" />;
  if (q.isError) {
    const gone = q.error instanceof ApiError && q.error.isNotFound;
    return gone ? (
      <EmptyState
        className="mx-4 mt-2"
        title="Pedido não encontrado"
        description="Ele pode ter sido cancelado, ou você saiu da comunidade."
      />
    ) : (
      <ErrorState
        className="mx-4 mt-2"
        message="Não deu para abrir o pedido."
        onRetry={() => void q.refetch()}
      />
    );
  }
  const r = q.data!;
  if (r.status === 'DONE' || r.status === 'CANCELLED') {
    return (
      <EmptyState
        className="mx-4 mt-2"
        dsIcon="ruler"
        title={
          r.status === 'DONE'
            ? `Feita${r.doneAt ? ` em ${assessmentDay(r.doneAt.slice(0, 10))}` : ''}`
            : REQUEST_STATUS_LABEL.CANCELLED
        }
        description={
          r.status === 'DONE' ? 'Este pedido já foi respondido.' : 'A equipe cancelou este pedido.'
        }
        action={
          r.assessmentId ? (
            <Button asChild size="lg">
              <Link href={`/progress/assessments/${r.assessmentId}`}>Ver a avaliação</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }
  return <AssessmentForm request={r} />;
}
