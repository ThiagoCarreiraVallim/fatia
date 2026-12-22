import { duration } from '@fatia/design';

/** Só para ações de navegação. Um contador ou ajuste de quantidade pode repetir o toque. */
export function acceptPagePress(last: number | null, now: number) {
  return last == null || now < last || now - last >= duration.base;
}

/** O navegador de abas guarda os parâmetros só na entrada da visita anterior. */
export function canReturnToParent(
  state:
    { history?: readonly unknown[]; routes: readonly { key: string; name: string }[] } | undefined,
  parent: string,
) {
  if (!state) return false;
  const previous = state.history?.at(-2);
  if (
    !previous ||
    typeof previous !== 'object' ||
    !('key' in previous) ||
    !('type' in previous) ||
    previous.type !== 'route'
  )
    return false;
  const route = state.routes.find((item) => item.key === previous.key);
  if (!route) return false;
  const path = '/' + route.name.replace(/(^|\/)index$/, '');
  return path.replace(/\/$/, '') === parent.replace(/\/$/, '');
}
