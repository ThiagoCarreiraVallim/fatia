import { duration } from '@fatia/design';

/** Só para ações de navegação. Um contador ou ajuste de quantidade pode repetir o toque. */
export function acceptPagePress(last: number | null, now: number) {
  return last == null || now < last || now - last >= duration.base;
}
