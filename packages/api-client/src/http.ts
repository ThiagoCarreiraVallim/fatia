import type { ApiTransport, UnauthorizedContext, UnauthorizedDecision } from './transport';
import { NetworkError, networkErrorKind } from './errors';
import { createDevLogger } from './dev-log';

// Escopo do módulo: não briga com o `process` global de quem tem `@types/node`. O Next e o
// babel do Expo trocam `process.env.NODE_ENV` pelo valor na build.
declare const process: { env: { NODE_ENV?: string } };

const warnOnce = createDevLogger({ warn: (message, detail) => console.warn(message, detail) });

/** O detalhe cru do erro só vai para o console em desenvolvimento, nunca para a tela. */
function logInDev(message: string, error: unknown): void {
  try {
    if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test') return;
  } catch {
    return;
  }
  warnOnce(message, error);
}

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Erro de API com o status HTTP preservado.
 *
 * O `Error` genérico que existia antes obrigava a comparar strings de mensagem
 * para distinguir um caso de outro. O caso concreto que motivou isto: a API
 * recusa refeição duplicada com `409 CONFLICT`, e a tela precisa dizer "essa
 * refeição já foi registrada" em vez de "falha ao salvar" — senão a pessoa acha
 * que não salvou e tenta de novo.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown = undefined,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** 402 `AI_PLAN_REQUIRED`: a função é do plano PRO (ADR 024). */
  get isPlanRequired(): boolean {
    return this.status === 402;
  }

  /**
   * 403 `AI_CONSENT_REQUIRED` (#384): falta o aceite da IA. Toda função de IA (chat, ditado,
   * foto do prato, rótulo) recusa assim, e a tela responde mostrando o aceite.
   */
  get isAiConsentRequired(): boolean {
    const corpo = this.body as { code?: unknown } | undefined;
    return this.status === 403 && corpo?.code === 'AI_CONSENT_REQUIRED';
  }
}

let transport: ApiTransport | null = null;

/**
 * Liga o pacote ao transporte do app. Precisa rodar uma vez, antes da primeira
 * chamada — o web faz no provider, o mobile no layout raiz.
 */
export function configureApiClient(next: ApiTransport): void {
  transport = next;
}

/** Só para teste: desfaz a configuração. */
export function resetApiClient(): void {
  transport = null;
}

/**
 * O transporte configurado, ou erro se ninguém configurou.
 *
 * Exportado porque o chat (#250) não passa por `apiFetch` — ele precisa do corpo
 * como stream — mas precisa das **mesmas** decisões de URL, cabeçalho e 401.
 */
export function getConfiguredTransport(): ApiTransport {
  return requireTransport();
}

function requireTransport(): ApiTransport {
  if (!transport) {
    throw new Error(
      '@fatia/api-client não foi configurado. Chame configureApiClient() na inicialização do app.',
    );
  }
  return transport;
}

export interface ApiFetchInit extends RequestInit {
  /**
   * Teto desta chamada, sobrepondo o do transporte.
   *
   * Existe por causa do reconhecimento de refeição por foto (#139): visão em CPU
   * leva de 20 a 60 s, e o gemma local já passou de 100 s. Com o teto padrão de
   * 15 s o cliente desiste, a pessoa vê "tempo excedido" e a inferência foi paga
   * do mesmo jeito — o timeout em cascata. Elevar o teto do transporte inteiro
   * resolveria isso e estragaria o resto: uma tela travada por 3 min em qualquer
   * outra rota é pior que um erro em 15 s.
   */
  timeoutMs?: number;
}

export async function apiFetch<T>(path: string, init?: ApiFetchInit): Promise<T> {
  const t = requireTransport();
  // Um 401 com o refresh token ainda bom é recuperável (#557): o transporte renova e pede para
  // refazer. Só uma vez — o segundo 401 volta ao transporte com `attempt: 2` e é lançado.
  for (let attempt = 1; ; attempt += 1) {
    const { res, authorization } = await sendOnce(t, path, init);
    if (res.status !== 401) return readResponse<T>(res, path, init);

    const body = await res
      .clone()
      .json()
      .catch(() => ({}));
    const decision = await askTransportOnUnauthorized(t, { path, body, attempt, authorization });
    if (decision === 'retry' && attempt === 1 && canResend(init?.body)) continue;
    throw new ApiError('Sessão expirada', 401, body);
  }
}

/**
 * Avisa o transporte do 401 e devolve a decisão dele. A renovação do token é uma requisição
 * também: se ela cai por rede, o pedido falha como `NetworkError` (a tela diz "sem conexão"),
 * não como "sessão expirada". Exportado para o chat e o ditado seguirem a mesma regra.
 */
export async function askTransportOnUnauthorized(
  t: Pick<ApiTransport, 'onUnauthorized'>,
  context: UnauthorizedContext,
): Promise<UnauthorizedDecision> {
  try {
    return await t.onUnauthorized?.(context);
  } catch (err) {
    const kind = networkErrorKind(err);
    if (!kind) throw err;
    logInDev(`[api] ${context.path}: renovação depois do 401 falhou (${kind})`, err);
    throw err instanceof NetworkError ? err : new NetworkError(kind, { cause: err });
  }
}

/** Corpo em stream já foi consumido na primeira ida; não dá para mandar de novo. */
function canResend(body: BodyInit | null | undefined): boolean {
  return !(typeof ReadableStream !== 'undefined' && body instanceof ReadableStream);
}

async function sendOnce(
  t: ApiTransport,
  path: string,
  init: ApiFetchInit | undefined,
): Promise<{ res: Response; authorization: string | null }> {
  const url = t.resolveUrl(path);
  const { timeoutMs, ...requestInit } = init ?? {};

  const headers = new Headers(init?.headers);
  let extra: HeadersInit | undefined;
  try {
    extra = await t.headers?.(path);
  } catch (err) {
    // Renovar o token é uma requisição também: sem rede, ela falha antes do `fetch` daqui, e o
    // cru ("Network request failed") chegava à tela. Outro erro (sessão inválida) segue igual.
    const kind = networkErrorKind(err);
    if (!kind) throw err;
    logInDev(`[api] ${init?.method ?? 'GET'} ${path}: cabeçalhos falharam (${kind})`, err);
    throw err instanceof NetworkError ? err : new NetworkError(kind, { cause: err });
  }
  if (extra) {
    new Headers(extra).forEach((value, key) => headers.set(key, value));
  }
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    timeoutMs ?? t.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  const doFetch = t.fetch ?? fetch;
  try {
    const res = await doFetch(url, {
      ...t.requestInit?.(),
      ...requestInit,
      headers,
      signal: controller.signal,
    });
    return { res, authorization: headers.get('Authorization') };
  } catch (err) {
    // Toda falha antes da resposta vira `NetworkError`, com a frase da tela na `message` (#493):
    // muita tela ainda lê `error.message`, e o cru ("fetch failed: java.net.ConnectException…
    // /192.168.x.x:3000") não pode chegar nela. O cru fica na `cause` e no log de dev.
    const kind = controller.signal.aborted ? 'timeout' : (networkErrorKind(err) ?? 'offline');
    logInDev(`[api] ${init?.method ?? 'GET'} ${path} falhou (${kind})`, err);
    throw new NetworkError(kind, { cause: err });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function readResponse<T>(res: Response, path: string, init?: ApiFetchInit): Promise<T> {
  // 204 (No Content) e 304 (Not Modified) não têm corpo — chamar .json() aqui
  // lança "Unexpected end of JSON input". Vale para todos os DELETEs da API.
  //
  // A checagem vem ANTES de `!res.ok` porque `res.ok` é falso para 304: tratá-lo
  // depois transforma "não modificado" em erro `HTTP 304`.
  if (res.status === 204 || res.status === 304) return undefined as T;

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string | string[] };
    const message = Array.isArray(body?.message)
      ? body.message.join(', ')
      : (body?.message ?? `HTTP ${res.status}`);
    if (res.status >= 500) logInDev(`[api] ${init?.method ?? 'GET'} ${path} → ${res.status}`, body);
    throw new ApiError(message, res.status, body);
  }

  // Handler do Nest que retorna `null` responde 200 sem corpo (ex.: o último
  // bloco de quem nunca teve um). Corpo vazio vira `null`, não erro de parse.
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
