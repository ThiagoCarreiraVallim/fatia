import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  select: vi.fn().mockResolvedValue(undefined),
  impact: vi.fn().mockResolvedValue(undefined),
  notify: vi.fn().mockResolvedValue(undefined),
  read: vi.fn(),
  write: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('expo-haptics', () => ({
  selectionAsync: native.select,
  impactAsync: native.impact,
  notificationAsync: native.notify,
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
vi.mock('expo-secure-store', () => ({ getItemAsync: native.read, setItemAsync: native.write }));

describe('retorno tátil', () => {
  beforeEach(() => {
    vi.resetModules();
    native.read.mockResolvedValue(null);
  });

  it('distingue escolha, confirmação e os três resultados', async () => {
    const { loadHaptics, haptic } = await import('../haptics');
    await loadHaptics();
    haptic('selection');
    haptic('confirmation');
    haptic('success');
    haptic('warning');
    haptic('error');
    expect(native.select).toHaveBeenCalledOnce();
    expect(native.impact).toHaveBeenCalledWith('light');
    expect(native.notify.mock.calls).toEqual([['success'], ['warning'], ['error']]);
  });

  it('não vibra antes de ler a preferência nem com a opção desligada', async () => {
    native.read.mockResolvedValue('off');
    const { loadHaptics, setHapticsEnabled, haptic } = await import('../haptics');
    haptic('success');
    await loadHaptics();
    haptic('success');
    expect(native.notify).not.toHaveBeenCalled();
    await setHapticsEnabled(true);
    expect(native.write).toHaveBeenCalledWith(expect.any(String), 'on');
    haptic('success');
    expect(native.notify).toHaveBeenCalledOnce();
  });

  it('absorve o segundo disparo do mesmo gesto sem esconder um erro', async () => {
    const { loadHaptics, haptic } = await import('../haptics');
    await loadHaptics();
    const time = vi.spyOn(Date, 'now').mockReturnValue(1000);
    haptic('selection');
    haptic('selection');
    haptic('error');
    time.mockReturnValue(1400);
    haptic('selection');
    expect(native.select).toHaveBeenCalledTimes(2);
    expect(native.notify).toHaveBeenCalledOnce();
  });

  it('tolera motor ausente e armazenamento indisponível sem perder a escolha em memória', async () => {
    const { loadHaptics, haptic, setHapticsEnabled, hapticsEnabled } = await import('../haptics');
    native.read.mockRejectedValueOnce(new Error('indisponível'));
    native.write.mockRejectedValueOnce(new Error('indisponível'));
    native.select.mockImplementationOnce(() => {
      throw new Error('sem motor');
    });
    native.notify.mockRejectedValueOnce(new Error('sem motor'));
    await loadHaptics();
    expect(() => haptic('selection')).not.toThrow();
    haptic('error');
    await setHapticsEnabled(false);
    haptic('selection');
    expect(hapticsEnabled()).toBe(false);
    expect(native.select).toHaveBeenCalledOnce();
  });
});

it('uma leitura antiga não reativa a vibração após a pessoa desligá-la', async () => {
  vi.resetModules();
  let loaded!: (choice: string) => void;
  native.read.mockReturnValueOnce(
    new Promise<string>((resolve) => {
      loaded = resolve;
    }),
  );
  const { loadHaptics, setHapticsEnabled, hapticsEnabled } = await import('../haptics');
  const pending = loadHaptics();
  await setHapticsEnabled(false);
  loaded('on');
  await pending;
  expect(hapticsEnabled()).toBe(false);
});
