'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { ConfirmSheet } from './confirm-sheet';
import { useDrawerGuard } from './drawer-guard';

const DEFAULT_DESCRIPTION = 'O que você mudou aqui ainda não foi salvo.';

/**
 * Rascunho mexido dentro de uma folha (#543, o `useDiscardGuard` do app, #483):
 * enquanto `dirty`, tocar fora, o Esc, arrastar para baixo e o `DrawerClose`
 * não fecham: perguntam "Descartar alterações?". Chame dentro do conteúdo do
 * `Drawer` e renderize o `dialog`.
 *
 * `confirm(action)` é para os botões do próprio formulário (Cancelar, Voltar):
 * com rascunho pergunta e só roda a ação no "Descartar"; sem rascunho, roda já.
 * Sem ação, fecha a folha.
 *
 * Quem salva passa `dirty` falso enquanto o salvar está pendente: o rascunho já
 * está indo, e o fechar do sucesso não pode perguntar.
 */
export function useDiscardGuard(dirty: boolean, description = DEFAULT_DESCRIPTION) {
  const drawer = useDrawerGuard();
  const id = useId();
  // A ação do "Descartar": fechar a folha ou a do botão que perguntou.
  const [pending, setPending] = useState<(() => void) | null>(null);
  // A pergunta só monta depois da primeira vez: assim a folha fechada não pesa
  // em toda folha guardada, e a descida dela ainda anima depois de responder.
  const [asked, setAsked] = useState(false);

  const close = useCallback(() => drawer?.discard(), [drawer]);
  const ask = useCallback(() => {
    setAsked(true);
    setPending(() => close);
  }, [close]);

  useEffect(() => {
    if (!drawer) return;
    drawer.setGuard(id, dirty ? ask : null);
    return () => drawer.setGuard(id, null);
  }, [drawer, id, dirty, ask]);

  const confirm = useCallback(
    (action?: () => void) => {
      const run = action ?? close;
      if (!dirty) return run();
      setAsked(true);
      setPending(() => run);
    },
    [dirty, close],
  );

  const dialog = asked ? (
    <ConfirmSheet
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
      title="Descartar alterações?"
      description={description}
      confirmLabel="Descartar"
      cancelLabel="Continuar editando"
      onConfirm={() => {
        const run = pending;
        setPending(null);
        run?.();
      }}
    />
  ) : null;

  return { confirm, dialog };
}

/** `useDiscardGuard` como elemento, para quem monta o próprio `Drawer` (o hook precisa estar dentro dele). */
export function DiscardGuard({ dirty, description }: { dirty: boolean; description?: string }) {
  return useDiscardGuard(dirty, description).dialog;
}
