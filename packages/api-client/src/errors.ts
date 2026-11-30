import { ApiError } from './http';

/**
 * Texto de erro para a pessoa, num lugar só (#493).
 *
 * Antes, cada tela mostrava `error.message`. Com a API fora do ar, o app chegou a mostrar
 * `fetch failed: java.net.ConnectException: Failed to connect to /192.168.18.37:3000` numa
 * folha do treino: nome de exceção Java e o IP interno da API. Aqui o erro vira frase curta em
 * português; o detalhe fica no log de desenvolvimento (`apiFetch`) e na `cause`.
 */

export type NetworkErrorKind = 'offline' | 'server-down' | 'timeout';

export const NETWORK_ERROR_TEXT: Record<NetworkErrorKind, string> = {
  offline: 'Sem conexão. Confira a internet e tente de novo.',
  'server-down': 'O servidor não respondeu. Tente de novo em instantes.',
  timeout: 'O servidor demorou para responder. Tente de novo.',
};

export const DEFAULT_ERROR_TEXT = 'Algo deu errado. Tente de novo.';

const STATUS_TEXT = {
  401: 'Sua sessão expirou. Entre de novo.',
  403: 'Você não tem permissão para fazer isso.',
  404: 'Não encontramos isso. Pode ter sido apagado.',
  429: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.',
  500: 'O servidor teve um problema. Tente de novo em instantes.',
} as const;

/**
 * Falha de `fetch` já traduzida: a `message` é a frase da tela e o erro cru fica na `cause`.
 * É o que `apiFetch` lança quando a requisição nem chega a ter resposta.
 */
export class NetworkError extends Error {
  constructor(
    readonly kind: NetworkErrorKind,
    options?: { cause?: unknown },
  ) {
    super(NETWORK_ERROR_TEXT[kind], options);
    this.name = 'NetworkError';
  }
}

// A ordem importa: o okhttp do Android diz `fetch failed: java.net.ConnectException`, e o
// "fetch failed" genérico (sem conexão) não pode ganhar do "conexão recusada" (servidor fora).
const TIMEOUT = /AbortError|TimeoutError|SocketTimeoutException|ETIMEDOUT|timed? ?out|aborted/i;
const SERVER_DOWN =
  /ConnectException|ECONNREFUSED|ECONNRESET|Failed to connect|Connection refused|socket hang up/i;
const OFFLINE =
  /fetch failed|Network request failed|Failed to fetch|NetworkError when attempting|Load failed|Network Error|UnknownHostException|ENOTFOUND|EAI_AGAIN|ENETUNREACH|internet connection appears to be offline/i;

/** Nome, mensagem e código do erro e das causas, para casar com os padrões acima. */
function describe(error: unknown, depth = 0): string {
  if (depth > 3 || error == null) return '';
  if (typeof error === 'string') return error;
  if (typeof error !== 'object') return '';
  const e = error as { name?: unknown; message?: unknown; code?: unknown; cause?: unknown };
  const parts = [e.name, e.message, e.code].filter((p) => typeof p === 'string');
  return [...parts, describe(e.cause, depth + 1)].join(' ');
}

/** O tipo de falha de rede, ou `null` se o erro não é de rede (inclui toda resposta HTTP). */
export function networkErrorKind(error: unknown): NetworkErrorKind | null {
  if (error instanceof NetworkError) return error.kind;
  if (error instanceof ApiError) return null;
  const text = describe(error);
  if (!text) return null;
  if (TIMEOUT.test(text)) return 'timeout';
  if (SERVER_DOWN.test(text)) return 'server-down';
  if (OFFLINE.test(text)) return 'offline';
  return null;
}

/**
 * Marcas de texto que não é para a pessoa: exceção, stack, URL, host, código de status, os
 * textos padrão do Nest e os "X not found" em inglês da API.
 */
const TECHNICAL =
  /Exception|Error\b|https?:\/\/|\/api\/|\bat \S+ \(|java\.|undici|\bE(?:CONN|NOTFOUND|AI_AGAIN|NETUNREACH|TIMEDOUT)|\bHTTP \d{3}\b|\d+\.\d+\.\d+\.\d+|Cannot (?:GET|POST|PUT|PATCH|DELETE|read)|\bnot found\b|\bundefined\b|\bnull\b|is not a function|is not defined|Unexpected token|JSON|Prisma|^(?:Bad Request|Unauthorized|Forbidden(?: resource)?|Not Found|Conflict|Too Many Requests|Internal Server Error|Service Unavailable|Bad Gateway|Gateway Timeout|Unprocessable Entity|Payload Too Large)$/i;

function isReadable(message: string): boolean {
  return message.trim().length > 0 && !TECHNICAL.test(message);
}

/**
 * A frase que a tela mostra para qualquer erro.
 *
 * - rede (sem conexão, servidor fora, tempo esgotado): frase fixa;
 * - 5xx: frase fixa, nunca o texto do servidor;
 * - 4xx: a frase do servidor se ela foi escrita para a pessoa (ex.: "Este desafio já
 *   terminou"); senão a frase do status (401, 403, 404, 429) ou o `fallback` da tela;
 * - erro local com frase legível passa; erro de programação vira o `fallback`.
 */
export function friendlyErrorMessage(
  error: unknown,
  fallback: string = DEFAULT_ERROR_TEXT,
): string {
  const kind = networkErrorKind(error);
  if (kind) return NETWORK_ERROR_TEXT[kind];

  if (error instanceof ApiError) {
    const { status } = error;
    if (status === 401) return STATUS_TEXT[401];
    if (status === 502 || status === 503 || status === 504)
      return NETWORK_ERROR_TEXT['server-down'];
    if (status >= 500) return STATUS_TEXT[500];
    if (isReadable(error.message)) return error.message;
    if (status === 403 || status === 404 || status === 429) return STATUS_TEXT[status];
    return fallback;
  }

  if (error instanceof Error && isReadable(error.message)) return error.message;
  // Texto solto (o detalhe de uma ferramenta do chat, por exemplo) segue a mesma regra.
  if (typeof error === 'string' && isReadable(error)) return error.trim();
  return fallback;
}
