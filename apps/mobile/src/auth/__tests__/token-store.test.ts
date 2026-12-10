import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * #557: o Logto gira o refresh token a cada renovação; o velho deixa de valer na hora. Se o
 * app morre no meio da gravação (atualização do APK, sistema matando o processo) com o access
 * token novo gravado e o refresh token velho, a próxima abertura leva `invalid_grant` e a pessoa
 * é deslogada. O refresh token novo vai primeiro, e cada gravação espera a anterior.
 */
const log: string[] = [];
let pending: Array<() => void> = [];

vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when-unlocked-this-device-only',
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(
    (key: string) =>
      new Promise<void>((resolve) => {
        log.push(`start:${key}`);
        pending.push(() => {
          log.push(`end:${key}`);
          resolve();
        });
      }),
  ),
  deleteItemAsync: vi.fn(
    (key: string) =>
      new Promise<void>((resolve) => {
        log.push(`start:${key}`);
        pending.push(() => {
          log.push(`end:${key}`);
          resolve();
        });
      }),
  ),
}));

const { secureTokenStore } = await import('../token-store');

/** Solta as gravações uma a uma, na ordem em que começaram. */
async function drain(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
    const next = pending.shift();
    if (next) next();
  }
}

describe('secureTokenStore.write (#557)', () => {
  beforeEach(() => {
    log.length = 0;
    pending = [];
  });

  it('grava o refresh token novo primeiro e só depois começa o resto', async () => {
    const done = secureTokenStore.write({
      accessToken: 'access-novo',
      refreshToken: 'refresh-novo',
      idToken: 'id-novo',
      expiresAt: 123,
    });
    // Antes de a gravação do refresh token terminar, nenhuma outra pode ter começado.
    await Promise.resolve();
    expect(log).toEqual(['start:fatia.refreshToken']);

    await drain();
    await done;
    expect(log[0]).toBe('start:fatia.refreshToken');
    expect(log[1]).toBe('end:fatia.refreshToken');
    expect(log.filter((l) => l.startsWith('start:'))).toHaveLength(4);
  });
});
