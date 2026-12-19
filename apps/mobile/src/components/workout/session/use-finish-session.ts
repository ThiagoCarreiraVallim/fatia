import { useMutation, useQueryClient } from '@tanstack/react-query';
import { haptic } from '@/theme/haptics';
import { invalidateSessionLists, workoutApi } from '@fatia/api-client';

/**
 * Finaliza a sessão e fica na mesma rota: com `completedAt`, a tela da sessão
 * vira o "Treino feito!" (prancha `Al-T5-Fim`), onde a sensação e a
 * observação são pedidas. Finalizar de novo é idempotente na API (#377).
 */
export function useFinishSession(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => workoutApi.finishSession(sessionId),
    onSuccess: async () => {
      haptic('success');
      qc.setQueryData(['workout', 'active'], null);
      void qc.invalidateQueries({ queryKey: ['workout', 'active'] });
      invalidateSessionLists(qc);
      void qc.invalidateQueries({ queryKey: ['workout', 'muscles'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      await qc.invalidateQueries({ queryKey: ['workout', 'session', sessionId] });
    },
  });
}
