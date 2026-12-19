import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useConfirm } from './confirm-drawer';

/** Confirma a saída por gesto, botão ou navegação programática com o mesmo diálogo da folha. */
export function PageDiscardGuard({ dirty }: { dirty: boolean }) {
  const navigation = useNavigation();
  const confirm = useConfirm();
  usePreventRemove(dirty, ({ data }) => {
    confirm({
      title: 'Descartar alterações?',
      description: 'O que você mudou aqui ainda não foi salvo.',
      confirmLabel: 'Descartar',
      cancelLabel: 'Continuar editando',
      destructive: true,
      onConfirm: () => navigation.dispatch(data.action),
    });
  });
  return null;
}
