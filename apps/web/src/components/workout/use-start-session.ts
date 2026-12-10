'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { activeSessionIdFromError, workoutApi } from '@fatia/api-client';

/**
 * Começa uma sessão: a tela de Treino passa a mostrar a sessão aberta. Se já
 * havia uma aberta (409, outra aba, o app, o MCP), mostra essa em vez de erro.
 */
export function useStartSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (planId: string | null) => {
      try {
        return await workoutApi.startSession({
          planId: planId ?? undefined,
          startedAt: new Date().toISOString(),
        });
      } catch (error) {
        if (activeSessionIdFromError(error)) return null;
        throw error;
      }
    },
    onSuccess: (session) => {
      if (session) qc.setQueryData(['workout', 'active'], session);
      void qc.invalidateQueries({ queryKey: ['workout', 'active'] });
    },
  });
}
