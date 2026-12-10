import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, configureApiClient, resetApiClient } from '../http';
import { NETWORK_ERROR_TEXT, NetworkError } from '../errors';
import type { ApiTransport } from '../transport';

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

const fetchMock = vi.fn();

/** Transporte mínimo: identidade na URL, `fetch` mockado. */
function configure(overrides: Partial<ApiTransport> = {}) {
  configureApiClient({
    resolveUrl: (path) => path,
    fetch: fetchMock as unknown as typeof fetch,
    ...overrides,
  });
}

describe('apiFetch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    configure();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetApiClient();
  });

  it('exige configuração antes do primeiro uso', async () => {
    resetApiClient();
    await expect(apiFetch('/api/foo')).rejects.toThrow('não foi configurado');
  });

  it('delega a montagem da URL ao transporte', async () => {
    configure({ resolveUrl: (path) => `https://api.exemplo${path}` });
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await apiFetch('/api/nutrition/summary?date=2026-05-19');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.exemplo/api/nutrition/summary?date=2026-05-19',
    );
  });

  it('soma os cabeçalhos do transporte — é assim que o mobile manda o Bearer', async () => {
    configure({ headers: () => ({ Authorization: 'Bearer abc123' }) });
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await apiFetch('/api/foo');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Headers).get('authorization')).toBe('Bearer abc123');
  });

  it('aceita cabeçalhos assíncronos, porque obter o token pode disparar refresh', async () => {
    configure({ headers: async () => ({ Authorization: 'Bearer renovado' }) });
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await apiFetch('/api/foo');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Headers).get('authorization')).toBe('Bearer renovado');
  });

  it('devolve o JSON já parseado em respostas 2xx', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [1, 2] }));
    await expect(apiFetch<{ items: number[] }>('/api/foo')).resolves.toEqual({ items: [1, 2] });
  });

  it.each([204, 304])('devolve undefined em %i, que não tem corpo', async (status) => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status }));
    await expect(apiFetch('/api/foo')).resolves.toBeUndefined();
  });

  it('devolve null em 200 sem corpo: é como o Nest responde um handler que retorna null', async () => {
    // Ex.: GET /workout/blocks/latest sem bloco nenhum (Al-T12). Antes, o
    // .json() lançava "Unexpected end of JSON input" e a tela caía no erro.
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
    await expect(apiFetch('/api/foo')).resolves.toBeNull();
  });

  it('usa body.message quando a resposta não é ok', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Bad input' }, { status: 400 }));
    await expect(apiFetch('/api/foo')).rejects.toThrow('Bad input');
  });

  it('junta as mensagens quando o Nest devolve um array de erros de validação', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { message: ['grams deve ser positivo', 'foodId é obrigatório'] },
        { status: 400 },
      ),
    );
    await expect(apiFetch('/api/foo')).rejects.toThrow(
      'grams deve ser positivo, foodId é obrigatório',
    );
  });

  it('cai para HTTP <status> quando o corpo não traz mensagem', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 500 }));
    await expect(apiFetch('/api/foo')).rejects.toThrow('HTTP 500');
  });

  it('preserva o status no ApiError — é como a tela distingue CONFLICT de falha genérica', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: 'Refeição já registrada' }, { status: 409 }),
    );
    const err = await apiFetch('/api/nutrition/meals', { method: 'POST' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect((err as ApiError).isConflict).toBe(true);
  });

  it('avisa o transporte no 401 antes de lançar', async () => {
    const onUnauthorized = vi.fn();
    configure({ onUnauthorized });
    fetchMock.mockResolvedValueOnce(jsonResponse({ source: 'proxy-no-token' }, { status: 401 }));
    await expect(apiFetch('/api/foo')).rejects.toThrow('Sessão expirada');
    expect(onUnauthorized).toHaveBeenCalledWith({
      path: '/api/foo',
      body: { source: 'proxy-no-token' },
      attempt: 1,
      authorization: null,
    });
  });

  // #557: o 401 com o refresh token ainda bom não pode virar "Sessão expirada". O transporte
  // renova e pede para refazer; o pedido sai de novo, uma vez, com o cabeçalho novo.
  it('401 seguido de "retry" do transporte refaz o pedido uma vez, com o cabeçalho novo', async () => {
    let token = 'velho';
    const onUnauthorized = vi.fn(async () => {
      token = 'novo';
      return 'retry' as const;
    });
    configure({ headers: () => ({ Authorization: `Bearer ${token}` }), onUnauthorized });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, { status: 401 }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    await expect(apiFetch('/api/foo', { method: 'POST', body: '{"a":1}' })).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const segunda = fetchMock.mock.calls[1]![1] as RequestInit;
    expect(new Headers(segunda.headers).get('Authorization')).toBe('Bearer novo');
    expect(segunda.body).toBe('{"a":1}');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledWith(
      expect.objectContaining({ attempt: 1, authorization: 'Bearer velho' }),
    );
  });

  it('o 401 do pedido refeito avisa o transporte com attempt 2 e não entra em laço', async () => {
    const onUnauthorized = vi.fn(async (_ctx: { attempt: number }) => 'retry' as const);
    configure({ onUnauthorized });
    fetchMock.mockResolvedValue(jsonResponse({}, { status: 401 }));

    const erro = await apiFetch('/api/foo').catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUnauthorized.mock.calls.map(([ctx]) => (ctx as { attempt: number }).attempt)).toEqual([
      1, 2,
    ]);
  });

  it('sem "retry" (o PWA só registra) o 401 é lançado sem refazer o pedido', async () => {
    configure({ onUnauthorized: vi.fn() });
    fetchMock.mockResolvedValue(jsonResponse({}, { status: 401 }));
    await expect(apiFetch('/api/foo')).rejects.toThrow('Sessão expirada');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('renovação que falha por rede dentro do 401 vira NetworkError, não "Sessão expirada"', async () => {
    configure({
      onUnauthorized: async () => {
        throw new TypeError('Network request failed');
      },
    });
    fetchMock.mockResolvedValue(jsonResponse({}, { status: 401 }));
    const erro = await apiFetch('/api/foo').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(NetworkError);
    expect((erro as NetworkError).kind).toBe('offline');
  });

  it('falha de rede vira NetworkError em português, com o erro cru na cause (#493)', async () => {
    const cru = new TypeError(
      'fetch failed: java.net.ConnectException: Failed to connect to /192.168.18.37:3000',
    );
    fetchMock.mockRejectedValueOnce(cru);
    const erro = await apiFetch('/api/workout/sessions/1', { method: 'DELETE' }).catch(
      (e: unknown) => e,
    );
    expect(erro).toBeInstanceOf(NetworkError);
    expect((erro as NetworkError).kind).toBe('server-down');
    expect((erro as Error).message).toBe(NETWORK_ERROR_TEXT['server-down']);
    expect((erro as Error).cause).toBe(cru);
  });

  it('"Network request failed" do React Native vira sem conexão', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(apiFetch('/api/foo')).rejects.toThrow(NETWORK_ERROR_TEXT.offline);
  });

  it('falha de rede ao renovar o token (nos cabeçalhos) também vira NetworkError', async () => {
    configure({
      headers: async () => {
        throw new TypeError('Network request failed');
      },
    });
    const erro = await apiFetch('/api/foo').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(NetworkError);
    expect((erro as NetworkError).kind).toBe('offline');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lança o texto de tempo esgotado quando estoura o timeout', async () => {
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const pending = apiFetch('/api/slow');
    pending.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(pending).rejects.toThrow(NETWORK_ERROR_TEXT.timeout);
  });

  it('respeita o timeout que o transporte definir', async () => {
    configure({ timeoutMs: 3_000 });
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const pending = apiFetch('/api/slow');
    pending.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(3_000);
    await expect(pending).rejects.toThrow(NETWORK_ERROR_TEXT.timeout);
  });

  it('marca Content-Type json quando há corpo', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await apiFetch('/api/foo', { method: 'POST', body: JSON.stringify({ a: 1 }) });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Headers).get('content-type')).toBe('application/json');
  });
});

describe('ApiError.isAiConsentRequired (#384)', () => {
  it('é o 403 com o código do aceite, e não qualquer 403', () => {
    expect(new ApiError('x', 403, { code: 'AI_CONSENT_REQUIRED' }).isAiConsentRequired).toBe(true);
    expect(new ApiError('x', 403, { code: 'FORBIDDEN' }).isAiConsentRequired).toBe(false);
    expect(new ApiError('x', 403).isAiConsentRequired).toBe(false);
  });
});
