import { useSyncExternalStore } from 'react';

// O App Router notifica os assinantes quando replaceState altera o endereço.
function subscribe(notify: () => void) {
  const replace = history.replaceState;
  history.replaceState = (...args) => {
    replace.apply(history, args);
    notify();
  };
  return () => {
    history.replaceState = replace;
  };
}

export function useSearchParams() {
  return new URLSearchParams(useSyncExternalStore(subscribe, () => location.search));
}
