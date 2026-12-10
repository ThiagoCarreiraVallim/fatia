import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, resetApiClient } from '@fatia/api-client';

vi.mock('expo/fetch', () => ({ fetch: vi.fn() }));
vi.mock('@/env', () => ({ env: { apiUrl: 'https://api.exemplo' } }));

const { installMobileApiTransport } = await import('../transport');

function response(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * #557: o 401 da API desligava a sessão (`onSessionEnded` → `signOut`, que revoga o refresh
 * token). Agora o transporte só pergunta à sessão se dá para recuperar, e refaz o pedido.
 */
describe('transporte do app no 401 (#557)', () => {
  afterEach(() => {
    resetApiClient();
    vi.unstubAllGlobals();
  });

  it('401 pede a recuperação com o token recusado e refaz o pedido, sem encerrar a sessão', async () => {
    let token = 'velho';
    const recoverFromUnauthorized = vi.fn(async () => {
      token = 'novo';
      return 'retry' as const;
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    installMobileApiTransport({
      getAccessToken: async () => token,
      recoverFromUnauthorized,
    });

    await expect(apiFetch('/api/foo')).resolves.toEqual({ ok: true });

    expect(recoverFromUnauthorized).toHaveBeenCalledWith({ rejectedToken: 'velho', attempt: 1 });
    const segunda = fetchMock.mock.calls[1]![1] as RequestInit;
    expect(new Headers(segunda.headers).get('Authorization')).toBe('Bearer novo');
  });

  it('o transporte não tem como encerrar a sessão por conta própria', async () => {
    // Quem decide é a sessão (invalid_grant, 401 repetido); o transporte não chama sair.
    const recoverFromUnauthorized = vi.fn(async () => 'ended' as const);
    const onSessionEnded = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(401)));
    installMobileApiTransport({
      getAccessToken: async () => 'x',
      recoverFromUnauthorized,
      onSessionEnded,
    } as Parameters<typeof installMobileApiTransport>[0]);

    await expect(apiFetch('/api/foo')).rejects.toThrow('Sessão expirada');
    expect(onSessionEnded).not.toHaveBeenCalled();
    expect(recoverFromUnauthorized).toHaveBeenCalledTimes(1);
  });
});
