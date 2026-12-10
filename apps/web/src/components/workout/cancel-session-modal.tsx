'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import {
  ApiError,
  friendlyErrorMessage,
  invalidateSessionLists,
  workoutApi,
  type WorkoutSession,
} from '@fatia/api-client';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: WorkoutSession;
  /**
   * O "Sair sem salvar" do "⋯" da sessão (#542) é o mesmo descarte do "Cancelar
   * treino" do Treino atual, dito como a pessoa pediu.
   */
  title?: string;
  confirmLabel?: string;
}

export function CancelSessionModal({
  open,
  onOpenChange,
  session,
  title = 'Cancelar treino',
  confirmLabel = 'Sim, cancelar treino',
}: Props) {
  const qc = useQueryClient();
  const router = useRouter();

  const cancel = useMutation({
    mutationFn: async () => {
      try {
        await workoutApi.deleteSession(session.id);
      } catch (err) {
        // Sessão já apagada em outro aparelho: o resultado é o que se queria.
        if (!(err instanceof ApiError && err.isNotFound)) throw err;
      }
    },
    onSuccess: () => {
      qc.setQueryData(['workout', 'active'], null);
      qc.invalidateQueries({ queryKey: ['workout', 'active'] });
      invalidateSessionLists(qc);
      onOpenChange(false);
      router.push('/workout');
    },
  });

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="px-4 pb-6">
        <DrawerHeader className="px-0">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>
            Isso irá apagar a sessão e todos os exercícios registrados. Essa ação não pode ser
            desfeita.
          </DrawerDescription>
        </DrawerHeader>

        <div className="mt-4 space-y-2">
          {cancel.error && (
            <p className="text-sm text-danger">
              Erro ao cancelar treino: {friendlyErrorMessage(cancel.error, 'Tente novamente.')}
            </p>
          )}

          <Button
            variant="destructive"
            className="w-full"
            onClick={() => cancel.mutate()}
            disabled={cancel.isPending}
          >
            {cancel.isPending ? 'Cancelando...' : confirmLabel}
          </Button>

          <DrawerClose asChild>
            <Button variant="ghost" className="w-full">
              Continuar treinando
            </Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
