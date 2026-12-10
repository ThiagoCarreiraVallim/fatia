'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import {
  activeSessionIdFromError,
  friendlyErrorMessage,
  planPreview,
  workoutApi,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useStartSession } from './use-start-session';
import { ExerciseDetailDrawer } from './exercise-detail-drawer';
import { MuscleDiagram } from './muscle-diagram';
import { ExerciseGroupLine, ExerciseThumb } from './plan-exercise-row';

/**
 * A prévia do treino antes de começar (#542, o #484 do app): exercícios com
 * séries e repetições, músculos, equipamento, duração estimada, o "como fazer"
 * de cada exercício e o "Começar". Quem pede a prévia monta a folha com o
 * `planId` (null fecha); na web a folha vai para um portal, então pode morar
 * dentro de um card do carrossel.
 */
export function PlanPreviewSheet({
  planId,
  onOpenChange,
}: {
  planId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const start = useStartSession();
  const plan = useQuery({
    queryKey: ['workout', 'plan', planId],
    queryFn: () => workoutApi.getPlan(planId!),
    enabled: planId != null,
  });
  const preview = plan.data ? planPreview(plan.data) : null;
  const empty = preview != null && preview.exercises.length === 0;
  // O 409 (sessão já aberta) não é erro: a mutação devolve null e leva à sessão.
  const startError = start.error && !activeSessionIdFromError(start.error);

  const [howToId, setHowToId] = useState<number | null>(null);
  const howTo = useQuery({
    queryKey: ['workout', 'exercise', howToId],
    queryFn: () => workoutApi.getExercise(howToId!),
    enabled: howToId != null,
  });

  // Cada abertura começa sem o erro da anterior.
  const resetStart = start.reset;
  useEffect(() => {
    if (planId) resetStart();
  }, [planId, resetStart]);

  const begin = () => {
    if (!planId || empty) return;
    start.mutate(planId, {
      onSuccess: () => {
        onOpenChange(false);
        router.push('/workout');
      },
    });
  };

  return (
    <>
      <Drawer open={planId != null} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[85dvh] bg-background">
          <DrawerHeader>
            <DrawerTitle className="font-display text-[22px] font-bold leading-7">
              {plan.data?.name ?? 'Treino'}
            </DrawerTitle>
            <DrawerDescription>{preview?.info ?? ' '}</DrawerDescription>
          </DrawerHeader>

          {plan.isLoading && (
            <div className="flex flex-col gap-3 p-4" aria-label="Carregando o treino…">
              <Skeleton className="h-24 rounded-3xl" />
              <Skeleton className="h-40 rounded-3xl" />
            </div>
          )}
          {plan.isError && (
            <div className="p-4">
              <ErrorState
                message={friendlyErrorMessage(plan.error, 'Não foi possível carregar o treino.')}
                onRetry={() => void plan.refetch()}
              />
            </div>
          )}

          {preview && (
            <>
              <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 pt-4">
                <div className="flex items-center gap-4 rounded-3xl bg-card p-4">
                  <MuscleDiagram
                    primaryMuscles={preview.primaryMuscles}
                    secondaryMuscles={preview.secondaryMuscles}
                    sizeClassName="w-14"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <p className="text-[13px] font-bold text-muted-foreground">Equipamento</p>
                    <p className="text-sm text-foreground">
                      {preview.equipment.length ? preview.equipment.join(', ') : 'Sem equipamento'}
                    </p>
                  </div>
                </div>

                {!empty && (
                  <ul className="rounded-3xl bg-card px-4">
                    {preview.exercises.map((e, i) => (
                      <li key={e.id} className={cn(i > 0 && 'border-t border-border')}>
                        <button
                          type="button"
                          aria-label={`${e.name}, ${e.summary}. Ver como fazer`}
                          onClick={() => setHowToId(e.exerciseId)}
                          className="anim-press flex min-h-16 w-full items-center gap-3 py-2.5 text-left"
                        >
                          <ExerciseThumb group={e.group} size={44} />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="line-clamp-2 text-sm font-bold text-foreground">
                              {e.name}
                            </span>
                            <ExerciseGroupLine group={e.group} detail="como fazer" />
                          </span>
                          <span className="shrink-0 text-sm font-bold text-foreground">
                            {e.summary}
                          </span>
                          <ChevronRight size={16} aria-hidden className="shrink-0 text-faint" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <DrawerFooter className="border-t border-border pt-3">
                {empty && (
                  <p className="text-center text-sm text-muted-foreground">
                    Este plano ainda não tem exercícios. Adicione pelo menos um para começar.
                  </p>
                )}
                {startError && (
                  <p role="alert" className="text-center text-sm text-danger">
                    Não foi possível começar o treino.
                  </p>
                )}
                <Button
                  size="xl"
                  className="w-full rounded-full"
                  disabled={empty || start.isPending}
                  onClick={begin}
                >
                  Começar
                </Button>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
      <ExerciseDetailDrawer
        exercise={howTo.data ?? null}
        open={howToId != null}
        onOpenChange={(open) => {
          if (!open) setHowToId(null);
        }}
      />
    </>
  );
}
