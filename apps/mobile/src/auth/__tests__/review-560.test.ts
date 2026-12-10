import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokenResponse } from '../oidc';

/**
 * Revisão do #560. O cofre do aparelho como um mapa em memória, com cada operação aplicada
 * na ordem em que foi pedida (fila do SecureStore nativo) e um tique de atraso.
 */
const vault = new Map<string, string>();
let onSetStart: ((key: string) => void) | null = null;

vi.mock('expo-secure-store', () => {
  const tick = () => new Promise<void>((r) => setTimeout(r, 0));
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when-unlocked-this-device-only',
    getItemAsync: vi.fn(async (key: string) => {
      await tick();
      return vault.get(key) ?? null;
    }),
    setItemAsync: vi.fn(async (key: string, value: string) => {
      const done = tick();
      // O toque da pessoa chega depois desta gravação entrar na fila.
      if (onSetStart) queueMicrotask(() => onSetStart?.(key));
      await done;
      vault.set(key, value);
    }),
    deleteItemAsync: vi.fn(async (key: string) => {
      await tick();
      vault.delete(key);
    }),
  };
});

const { secureTokenStore } = await import('../token-store');
const { SessionManager } = await import('../session-manager');

const NOW = 1_800_000_000_000;

function tokenResponse(): TokenResponse {
  return {
    access_token: 'access-novo',
    refresh_token: 'refresh-2',
    id_token: 'id-2',
    expires_in: 3600,
    token_type: 'Bearer',
  };
}

function build(refresh: ReturnType<typeof vi.fn>, onSessionEnded = vi.fn()) {
  return new SessionManager({
    store: secureTokenStore,
    endpoints: async () => ({
      authorizationEndpoint: 'https://auth.exemplo/oidc/auth',
      tokenEndpoint: 'https://auth.exemplo/oidc/token',
      endSessionEndpoint: null,
      userinfoEndpoint: null,
    }),
    clientId: 'app-nativo',
    resource: 'https://api.exemplo',
    onSessionEnded,
    now: () => NOW,
    refresh: refresh as never,
  });
}

const flush = () => new Promise<void>((r) => setTimeout(r, 20));

describe('revisão #560', () => {
  beforeEach(() => {
    vault.clear();
    onSetStart = null;
  });

  it('"Sair" durante a gravação da renovação não deixa sessão no cofre para a próxima abertura', async () => {
    // Sessão vencida: a próxima chamada renova.
    vault.set('fatia.accessToken', 'access-antigo');
    vault.set('fatia.refreshToken', 'refresh-1');
    vault.set('fatia.idToken', 'id-1');
    vault.set('fatia.expiresAt', String(NOW - 1));

    const manager = build(vi.fn().mockResolvedValue(tokenResponse()));
    await manager.restore();

    // A pessoa toca em "Sair" (signOut → manager.clear) no instante em que o cofre começa a
    // gravar a sessão renovada.
    let signOut: Promise<void> | null = null;
    onSetStart = (key) => {
      if (key === 'fatia.refreshToken' && !signOut) signOut = manager.clear();
    };

    await manager.getAccessToken().catch(() => null);
    await signOut;
    await flush();

    // Próxima abertura do app.
    const reopened = build(vi.fn());
    expect(await reopened.restore()).toBeNull();
  });

  it('401 numa sessão sem refresh token encerra de fato, em vez de "ended" com a sessão aberta', async () => {
    // Estado que a corrida acima deixa no cofre: access token válido, sem refresh token.
    vault.set('fatia.accessToken', 'access-valido');
    vault.set('fatia.expiresAt', String(NOW + 3_600_000));
    const onSessionEnded = vi.fn();
    const manager = build(vi.fn(), onSessionEnded);
    await manager.restore();

    const decision = await manager.recoverFromUnauthorized({
      rejectedToken: 'access-valido',
      attempt: 1,
    });

    // O `apiFetch` não refaz um "ended" (não há attempt 2): se a sessão não acabar aqui, cada
    // tela mostra "Sessão expirada" até o access token vencer, sem levar ao login.
    expect(decision).toBe('ended');
    expect(onSessionEnded).toHaveBeenCalled();
    expect(manager.current).toBeNull();
  });
});
