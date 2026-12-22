import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import { duration } from '@fatia/design';

const key = 'fatia.haptics';

const feedback = {
  selection: () => Haptics.selectionAsync(),
  confirmation: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

type Feedback = keyof typeof feedback;
let enabled: boolean | undefined;
let last: { kind: Feedback; at: number } | undefined;
let pendingWrite = Promise.resolve();

/** Silêncio até ler a escolha. Uma leitura atrasada não desfaz uma mudança manual. */
export async function loadHaptics(): Promise<void> {
  try {
    const value = await SecureStore.getItemAsync(key);
    enabled ??= value !== 'off';
  } catch {
    enabled ??= true;
  }
}

export function hapticsEnabled(): boolean {
  return enabled === true;
}

export function setHapticsEnabled(value: boolean): Promise<void> {
  enabled = value;
  last = undefined;
  // Duas trocas rápidas precisam chegar ao armazenamento na ordem dos toques.
  pendingWrite = pendingWrite
    .then(() => SecureStore.setItemAsync(key, value ? 'on' : 'off'))
    .catch(() => undefined);
  return pendingWrite;
}

/** O estado visual e o anúncio ao leitor independem do motor do aparelho. */
export function haptic(kind: Feedback): void {
  if (!enabled) return;
  const at = Date.now();
  if (last?.kind === kind && at >= last.at && at - last.at < duration.fast) return;
  last = { kind, at };
  try {
    void feedback[kind]().catch(() => undefined);
  } catch {
    // Motor ausente ou indisponível neste dispositivo.
  }
}
