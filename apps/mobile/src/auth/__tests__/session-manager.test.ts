import { describe, expect, it, vi } from 'vitest';
import { NetworkError } from '@fatia/api-client';
import { OidcError, type TokenResponse } from '../oidc';
import { SessionManager, toStoredSession } from '../session-manager';
import type { StoredSession, TokenStore } from '../token-store';

const NOW = 1_800_000_000_000;

function memoryStore(
  initial: StoredSession | null = null,
): TokenStore & { value: StoredSession | null } {
  return {
    value: initial,
    async read() {
      return this.value;
    },
    async write(session) {
      this.value = session;
    },
    async clear() {
      this.value = null;
    },
  };
}

function session(overrides: Partial<StoredSession> = {}): StoredSession {
  return {
    accessToken: 'access-antigo',
    refreshToken: 'refresh-1',
    idToken: 'id-1',
    expiresAt: NOW + 3_600_000,
    ...overrides,
  };
}

function tokenResponse(overrides: Partial<TokenResponse> = {}): TokenResponse {
  return {
    access_token: 'access-novo',
    refresh_token: 'refresh-2',
    id_token: 'id-2',
    expires_in: 3600,
    token_type: 'Bearer',
    ...overrides,
  };
}

function build(opts: {
  store: TokenStore;
  refresh?: ReturnType<typeof vi.fn>;
  onSessionEnded?: (reason: string) => void;
  onTokens?: (s: StoredSession) => void;
  now?: number;
}) {
  const onSessionEnded = vi.fn(opts.onSessionEnded);
  const manager = new SessionManager({
    store: opts.store,
    endpoints: async () => ({
      authorizationEndpoint: 'https://auth.exemplo/oidc/auth',
      tokenEndpoint: 'https://auth.exemplo/oidc/token',
      endSessionEndpoint: null,
      userinfoEndpoint: null,
    }),
    clientId: 'app-nativo',
    resource: 'https://api.exemplo',
    onSessionEnded,
    onTokens: opts.onTokens,
    now: () => opts.now ?? NOW,
    refresh: (opts.refresh ?? vi.fn()) as never,
  });
  return { manager, onSessionEnded };
}

describe('SessionManager', () => {
  it('devolve null quando não há nada no cofre', async () => {
    const { manager } = build({ store: memoryStore(null) });
    await expect(manager.getAccessToken()).resolves.toBeNull();
  });

  it('devolve o token guardado enquanto ele estiver válido, sem ir à rede', async () => {
    const refresh = vi.fn();
    const { manager } = build({ store: memoryStore(session()), refresh });
    await expect(manager.getAccessToken()).resolves.toBe('access-antigo');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('renova antes de expirar de fato — um token com 30 s de vida não sobrevive à requisição', async () => {
    const refresh = vi.fn().mockResolvedValue(tokenResponse());
    const { manager } = build({
      store: memoryStore(session({ expiresAt: NOW + 30_000 })),
      refresh,
    });
    await expect(manager.getAccessToken()).resolves.toBe('access-novo');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('renova uma vez só quando várias telas pedem token ao mesmo tempo', async () => {
    // É o caso da tela de progresso: cinco gráficos, cinco queries simultâneas.
    // Com rotação de refresh token, cinco refreshes fariam quatro falharem com
    // invalid_grant e derrubariam a sessão.
    let resolveRefresh!: (value: TokenResponse) => void;
    const refreshed = new Promise<TokenResponse>((resolve) => {
      resolveRefresh = resolve;
    });
    const refresh = vi.fn(() => refreshed);
    const { manager } = build({
      store: memoryStore(session({ expiresAt: NOW - 1 })),
      refresh,
    });

    const pending = Promise.all([
      manager.getAccessToken(),
      manager.getAccessToken(),
      manager.getAccessToken(),
      manager.getAccessToken(),
      manager.getAccessToken(),
    ]);
    resolveRefresh(tokenResponse());

    await expect(pending).resolves.toEqual([
      'access-novo',
      'access-novo',
      'access-novo',
      'access-novo',
      'access-novo',
    ]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('preserva o refresh token antigo quando a resposta não traz um novo', async () => {
    const store = memoryStore(session({ expiresAt: NOW - 1 }));
    const refresh = vi.fn().mockResolvedValue(tokenResponse({ refresh_token: undefined }));
    const { manager } = build({ store, refresh });
    await manager.getAccessToken();
    expect(store.value?.refreshToken).toBe('refresh-1');
  });

  it('encerra a sessão quando o refresh token morreu', async () => {
    const store = memoryStore(session({ expiresAt: NOW - 1 }));
    const refresh = vi.fn().mockRejectedValue(new OidcError('invalid_grant', 'expirado'));
    const { manager, onSessionEnded } = build({ store, refresh });

    await expect(manager.getAccessToken()).resolves.toBeNull();
    expect(store.value).toBeNull();
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
    expect(onSessionEnded).toHaveBeenCalledWith('invalid_grant');
  });

  // #557: devolver o token vencido "para a sessão sobreviver" fazia a API responder 401, e o
  // 401 deslogava. A falha passageira agora é erro de rede: nem token vencido, nem pedido sem token.
  it('refresh que falha por rede não derruba a sessão e falha como NetworkError', async () => {
    // Treinar no subsolo da academia não pode custar o login.
    const store = memoryStore(session({ expiresAt: NOW - 1 }));
    const refresh = vi.fn().mockRejectedValue(new TypeError('Network request failed'));
    const { manager, onSessionEnded } = build({ store, refresh });

    const erro = await manager.getAccessToken().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(NetworkError);
    expect((erro as NetworkError).kind).toBe('offline');
    expect(store.value?.refreshToken).toBe('refresh-1');
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('Logto fora (erro que não é invalid_grant) também é passageiro', async () => {
    const store = memoryStore(session({ expiresAt: NOW - 1 }));
    const refresh = vi.fn().mockRejectedValue(new OidcError('server_error', 'reiniciando'));
    const { manager, onSessionEnded } = build({ store, refresh });

    await expect(manager.getAccessToken()).rejects.toBeInstanceOf(NetworkError);
    expect(store.value).not.toBeNull();
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('encerra a sessão se o token venceu e não há refresh token', async () => {
    const store = memoryStore(session({ expiresAt: NOW - 1, refreshToken: null }));
    const { manager, onSessionEnded } = build({ store });
    await expect(manager.getAccessToken()).resolves.toBeNull();
    expect(onSessionEnded).toHaveBeenCalledWith('no-refresh-token');
    expect(store.value).toBeNull();
  });

  it('limpa o cofre no logout', async () => {
    const store = memoryStore(session());
    const { manager } = build({ store });
    await manager.restore();
    await manager.clear();
    expect(store.value).toBeNull();
    expect(manager.current).toBeNull();
  });

  it('volta a renovar depois de um refresh concluído — a promessa não fica presa', async () => {
    const store = memoryStore(session({ expiresAt: NOW - 1 }));
    const refresh = vi
      .fn()
      .mockResolvedValueOnce(tokenResponse({ expires_in: 0 }))
      .mockResolvedValueOnce(tokenResponse({ access_token: 'access-terceiro' }));
    const { manager } = build({ store, refresh });

    await expect(manager.getAccessToken()).resolves.toBe('access-novo');
    await expect(manager.getAccessToken()).resolves.toBe('access-terceiro');
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

describe('toStoredSession', () => {
  it('converte expires_in em instante absoluto', () => {
    expect(toStoredSession(tokenResponse({ expires_in: 120 }), NOW)).toEqual({
      accessToken: 'access-novo',
      refreshToken: 'refresh-2',
      idToken: 'id-2',
      expiresAt: NOW + 120_000,
    });
  });
});

describe('SessionManager — tokens novos para o IdentitySync (ADR 050)', () => {
  it('avisa os tokens do refresh, mas não os que vieram do cofre no restore', async () => {
    const onTokens = vi.fn();
    const refresh = vi.fn().mockResolvedValue(tokenResponse());
    const { manager } = build({
      store: memoryStore(session({ expiresAt: NOW - 1 })),
      refresh,
      onTokens,
    });
    await manager.restore();
    expect(onTokens).not.toHaveBeenCalled();

    await manager.getAccessToken();
    expect(onTokens).toHaveBeenCalledTimes(1);
    expect(onTokens.mock.calls[0]![0]).toMatchObject({ idToken: 'id-2' });
  });

  it('forceRefresh renova mesmo com o token ainda válido (depois da troca de e-mail)', async () => {
    const onTokens = vi.fn();
    const refresh = vi.fn().mockResolvedValue(tokenResponse({ id_token: 'id-com-email-novo' }));
    const { manager } = build({ store: memoryStore(session()), refresh, onTokens });
    await manager.restore();

    await expect(manager.forceRefresh()).resolves.toBe('access-novo');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(manager.current?.idToken).toBe('id-com-email-novo');
    expect(onTokens).toHaveBeenCalledTimes(1);
  });

  // #515: "Sair da conta" com o token vencido. A tela pede dados, a renovação
  // sai, a pessoa confirma o sair e o cofre é limpo; quando a renovação volta,
  // ela não pode regravar a sessão de quem acabou de sair.
  it('sair durante uma renovação não deixa a resposta dela ressuscitar a sessão', async () => {
    let answer: (res: TokenResponse) => void = () => undefined;
    const refresh = vi.fn(
      () =>
        new Promise<TokenResponse>((resolve) => {
          answer = resolve;
        }),
    );
    const onTokens = vi.fn();
    const store = memoryStore(session({ expiresAt: NOW - 1 }));
    const { manager } = build({ store, refresh, onTokens });

    const pending = manager.getAccessToken();
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await manager.clear();
    answer(tokenResponse());

    await expect(pending).resolves.toBeNull();
    expect(store.value).toBeNull();
    expect(manager.current).toBeNull();
    expect(onTokens).not.toHaveBeenCalled();
  });
});

/**
 * #557: um 401 da API não é "sessão acabou". Com o refresh token ainda bom, renova e o pedido
 * é refeito uma vez; só `invalid_grant` ou o 401 com o token recém-renovado encerram.
 */
describe('SessionManager.recoverFromUnauthorized (#557)', () => {
  it('401 com refresh token válido renova (forceRefresh) e manda refazer', async () => {
    const store = memoryStore(session());
    const refresh = vi.fn().mockResolvedValue(tokenResponse());
    const { manager, onSessionEnded } = build({ store, refresh });
    await manager.restore();

    await expect(
      manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 }),
    ).resolves.toBe('retry');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(manager.current?.accessToken).toBe('access-novo');
    expect(store.value?.refreshToken).toBe('refresh-2');
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('dois 401 ao mesmo tempo geram uma renovação só', async () => {
    let answer: (res: TokenResponse) => void = () => undefined;
    const refresh = vi.fn(
      () =>
        new Promise<TokenResponse>((resolve) => {
          answer = resolve;
        }),
    );
    const { manager } = build({ store: memoryStore(session()), refresh });
    await manager.restore();

    const both = Promise.all([
      manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 }),
      manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 }),
    ]);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    answer(tokenResponse());

    await expect(both).resolves.toEqual(['retry', 'retry']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('o 401 que chega depois de outra renovação só refaz, sem renovar de novo', async () => {
    // Com rotação, renovar duas vezes com o mesmo refresh token leva invalid_grant.
    const refresh = vi.fn().mockResolvedValue(tokenResponse());
    const { manager } = build({ store: memoryStore(session()), refresh });
    await manager.restore();

    await manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 });
    await expect(
      manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 }),
    ).resolves.toBe('retry');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('401 de novo com o token recém-renovado encerra a sessão, sem laço', async () => {
    const store = memoryStore(session());
    const refresh = vi.fn().mockResolvedValue(tokenResponse());
    const { manager, onSessionEnded } = build({ store, refresh });
    await manager.restore();

    await expect(
      manager.recoverFromUnauthorized({ rejectedToken: 'access-novo', attempt: 2 }),
    ).resolves.toBe('ended');
    expect(refresh).not.toHaveBeenCalled();
    expect(store.value).toBeNull();
    expect(onSessionEnded).toHaveBeenCalledWith('repeated-401');
  });

  it('invalid_grant na renovação do 401 encerra a sessão', async () => {
    const store = memoryStore(session());
    const refresh = vi.fn().mockRejectedValue(new OidcError('invalid_grant', 'revogado'));
    const { manager, onSessionEnded } = build({ store, refresh });
    await manager.restore();

    await expect(
      manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 }),
    ).resolves.toBe('ended');
    expect(store.value).toBeNull();
    expect(onSessionEnded).toHaveBeenCalledWith('invalid_grant');
  });

  it('renovação do 401 sem rede não desloga e falha como NetworkError', async () => {
    const store = memoryStore(session());
    const refresh = vi.fn().mockRejectedValue(new TypeError('Network request failed'));
    const { manager, onSessionEnded } = build({ store, refresh });
    await manager.restore();

    await expect(
      manager.recoverFromUnauthorized({ rejectedToken: 'access-antigo', attempt: 1 }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(store.value).not.toBeNull();
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it('sem sessão no cofre, o 401 não refaz nem encerra de novo', async () => {
    const refresh = vi.fn();
    const { manager, onSessionEnded } = build({ store: memoryStore(null), refresh });
    await expect(
      manager.recoverFromUnauthorized({ rejectedToken: null, attempt: 1 }),
    ).resolves.toBe('ended');
    expect(refresh).not.toHaveBeenCalled();
    expect(onSessionEnded).not.toHaveBeenCalled();
  });
});
