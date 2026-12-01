import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ApiError, assessmentDay, assessmentKeys, assessmentsApi } from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { AssessmentFormScreen } from '@/components/progress/assessments/assessment-form';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';

/** A avaliação pedida pela equipe (prancha Al-G3b, #383), aberta pelo "Para fazer". */
export default function AssessmentRequestScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({
    queryKey: assessmentKeys.request(id),
    queryFn: () => assessmentsApi.request(id),
  });

  if (q.isLoading) {
    return (
      <Screen>
        <LoadingState label="Abrindo o pedido…" />
      </Screen>
    );
  }
  if (q.isError) {
    const gone = q.error instanceof ApiError && q.error.isNotFound;
    return (
      <Screen>
        {gone ? (
          <EmptyState
            title="Pedido não encontrado"
            description="Ele pode ter sido cancelado, ou você saiu da comunidade."
          />
        ) : (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Screen>
    );
  }
  const r = q.data!;
  if (r.status === 'DONE' || r.status === 'CANCELLED') {
    return (
      <Screen title={r.title}>
        <EmptyState
          title={
            r.status === 'DONE'
              ? `Feita${r.doneAt ? ` em ${assessmentDay(r.doneAt.slice(0, 10))}` : ''}`
              : 'Cancelada'
          }
          description={
            r.status === 'DONE'
              ? 'Este pedido já foi respondido.'
              : 'A equipe cancelou este pedido.'
          }
          action={
            r.assessmentId ? (
              <Button
                onPress={() => router.replace(`/progress/assessments/${r.assessmentId}` as never)}
              >
                Ver a avaliação
              </Button>
            ) : undefined
          }
        />
      </Screen>
    );
  }
  return <AssessmentFormScreen request={r} />;
}
