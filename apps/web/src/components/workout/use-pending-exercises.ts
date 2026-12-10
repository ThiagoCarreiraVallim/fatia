'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addPendingExercise,
  dropPendingExercise,
  endedExercisesKey,
  toggleEndedExercise,
  pendingExercisesKey,
  pendingExercisesQueryOptions,
  type PendingExercise,
} from '@fatia/api-client';

/**
 * Exercícios escolhidos na busca e ainda sem série, no cache comum do React
 * Query (mesma chave e regras do app, em `@fatia/api-client`). Observado aqui,
 * não some com a coleta do cache; `add` e `drop` gravam nele, então tirar um
 * exercício vale quando a sessão volta à tela.
 */
export function usePendingExercises(sessionId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: pendingExercisesKey(sessionId),
    queryFn: () => qc.getQueryData<PendingExercise[]>(pendingExercisesKey(sessionId)) ?? [],
    initialData: [] as PendingExercise[],
    ...pendingExercisesQueryOptions,
  });

  const add = useCallback(
    (exercise: PendingExercise) =>
      qc.setQueryData<PendingExercise[]>(pendingExercisesKey(sessionId), (current) =>
        addPendingExercise(current, exercise),
      ),
    [qc, sessionId],
  );

  // Tirar do treino: some dos escolhidos e deixa de estar encerrado (#542),
  // para voltar aberto se for escolhido de novo.
  const drop = useCallback(
    (exerciseId: number) => {
      qc.setQueryData<PendingExercise[]>(pendingExercisesKey(sessionId), (current) =>
        dropPendingExercise(current, exerciseId),
      );
      qc.setQueryData<number[]>(endedExercisesKey(sessionId), (current) =>
        toggleEndedExercise(current, exerciseId, false),
      );
    },
    [qc, sessionId],
  );

  return { pending: query.data, add, drop };
}

/**
 * "Encerrar exercício" (#542, o #473 do app): os exercícios encerrados antes das
 * séries todas, no mesmo cache comum dos escolhidos e pelo mesmo motivo — valem
 * na sessão, no "Treino atual" e na barra do treino minimizado, e sobrevivem a
 * sair da tela e voltar. Não vão ao servidor: não há série a gravar.
 */
export function useEndedExercises(sessionId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: endedExercisesKey(sessionId),
    queryFn: () => qc.getQueryData<number[]>(endedExercisesKey(sessionId)) ?? [],
    initialData: [] as number[],
    ...pendingExercisesQueryOptions,
  });

  const setEnded = useCallback(
    (exerciseId: number, ended: boolean) =>
      qc.setQueryData<number[]>(endedExercisesKey(sessionId), (current) =>
        toggleEndedExercise(current, exerciseId, ended),
      ),
    [qc, sessionId],
  );

  return { ended: query.data, setEnded };
}
