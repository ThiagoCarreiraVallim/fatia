import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useConfirm } from './confirm-drawer';
import { useAnyDrawerOpen } from './drawer';

/** As telas são abas. Sair delas pode desmontar o formulário sem disparar beforeRemove. */
export function usePageDiscard(dirty: boolean, parent: Href) {
  const router = useRouter();
  const confirm = useConfirm();
  const drawerOpen = useAnyDrawerOpen();
  const leave = useCallback(
    (action: () => void) => {
      if (!dirty) return action();
      confirm({
        title: 'Descartar alterações?',
        description: 'O que você mudou aqui ainda não foi salvo.',
        confirmLabel: 'Descartar',
        cancelLabel: 'Continuar editando',
        destructive: true,
        onConfirm: action,
      });
    },
    [dirty, confirm],
  );
  const back = useCallback(() => {
    leave(() => (router.canGoBack() ? router.back() : router.replace(parent)));
  }, [leave, router, parent]);
  useFocusEffect(
    useCallback(() => {
      if (!dirty || drawerOpen) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => subscription.remove();
    }, [dirty, drawerOpen, back]),
  );
  return { leave, back };
}
