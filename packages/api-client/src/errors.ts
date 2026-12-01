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
  /fetch failed|Network request failed|Failed to fetch|NetworkError when attempting|\bLoad failed\b|Network Error|UnknownHostException|ENOTFOUND|EAI_AGAIN|ENETUNREACH|internet connection appears to be offline/i;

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
 * Marcas de texto que não é para a pessoa: exceção, stack, URL com host, IP, código de status,
 * nome de variável, os textos padrão do Nest e os "X not found" em inglês da API.
 */
const TECHNICAL =
  /Exception|Error\b|https?:\/\/[\w-]+(?:\.[\w-]+)*(?::\d+)?\/?\w|\/api\/|\bat \S+ \(|java\.|undici|\bE(?:CONN|NOTFOUND|AI_AGAIN|NETUNREACH|TIMEDOUT)|\bHTTP \d{3}\b|\d+\.\d+\.\d+\.\d+|Cannot (?:GET|POST|PUT|PATCH|DELETE|read)|\bnot found\b|\bundefined\b|\bnull\b|is not a function|is not defined|Unexpected token|JSON|Prisma|^(?:Bad Request|Unauthorized|Forbidden(?: resource)?|Not Found|Conflict|Too Many Requests|Internal Server Error|Service Unavailable|Bad Gateway|Gateway Timeout|Unprocessable Entity|Payload Too Large)$/i;

/** `planId`, `foodName`: nome de campo, escrito para quem programa. */
const CAMEL_CASE = /\b[a-z]+[A-Z][A-Za-z0-9]*\b/;
/** `LOGTO_MOBILE_APP_ID`: nome de variável de ambiente ou de código. */
const CONSTANT_NAME = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;

/**
 * Sinais de português. Acento basta; sem acento, uma palavra comum que não existe em inglês
 * ("de", "um", "para", "não"...). Precisa de espaço antes, senão ".com" contaria como "com".
 */
const PORTUGUESE =
  /[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]|(?:^|\s)(?:o|de|da|das|dos|um|uma|que|mais|para|com|os|e|em|na|nas|nos|seu|sua|por|pelo|pela|este|esta|esse|essa|ao|sem|nesta|neste|foi|tente|informe|escreva|ainda|aqui)(?=[\s,.!?:;]|$)/i;

/** Palavras comuns das mensagens em inglês que aparecem em erro de código e da API. */
const ENGLISH =
  /\b(?:the|is|are|was|of|to|in|by|for|with|already|required|missing|invalid|failed|failure|unknown|unavailable|exists|must|should|cannot|can't|expected|received|use|used|not|no|token|error|denied|allowed|exceeded|timeout|empty)\b/i;

/**
 * Uma palavra "de verdade" (só letras, 3 ou mais). `sign-in-exp 503` não tem nenhuma: é um
 * código, não uma frase.
 */
const PLAIN_WORD = /(?:^|\s)[A-Za-zÀ-ÿ]{3,}[.,!?:;]?(?=\s|$)/;

function isReadable(message: string): boolean {
  const text = message.trim();
  if (!text) return false;
  if (TECHNICAL.test(text) || CAMEL_CASE.test(text) || CONSTANT_NAME.test(text)) return false;
  if (!PLAIN_WORD.test(text)) return false;
  // Sem sinal de português e com palavra de inglês: "planId required", "Exercise name already
  // in use". Frase curta sem acento ("Senha incorreta") não tem palavra de inglês e passa.
  if (!PORTUGUESE.test(text) && ENGLISH.test(text)) return false;
  return true;
}

/**
 * O que a pessoa lê quando a mensagem de uma ferramenta do chat é técnica. A categoria é a de
 * `formatToolError` (apps/api/src/mcp/mcp-error.ts).
 */
const TOOL_CATEGORY_TEXT: Record<string, string> = {
  INVALID_INPUT: 'Algum dado foi enviado num formato que o Fatia não aceita.',
  NOT_FOUND: 'Não encontrei o registro. Ele pode ter sido apagado.',
  CONFLICT: 'Isso conflita com o que já está registrado.',
  UNAUTHORIZED: STATUS_TEXT[401],
  RATE_LIMITED: STATUS_TEXT[429],
  INTERNAL: STATUS_TEXT[500],
};

/**
 * `[CATEGORIA] mensagem\nDICA para o modelo` → a mensagem, ou a frase da categoria se ela for
 * técnica. A etiqueta e a dica são para o modelo e nunca aparecem. `null` se não é desse formato.
 */
function toolErrorDetail(text: string): string | null {
  const match = /^\[([A-Z_]+)\] ([^\n]*)/.exec(text.trim());
  if (!match) return null;
  const [, category, message] = match;
  if (isReadable(message)) return message.trim();
  return TOOL_CATEGORY_TEXT[category] ?? DEFAULT_ERROR_TEXT;
}

/**
 * A frase que a tela mostra para qualquer erro.
 *
 * - rede (sem conexão, servidor fora, tempo esgotado): frase fixa;
 * - resposta da API: a frase do servidor se ela foi escrita para a pessoa (ex.: "Este desafio já
 *   terminou", "O reconhecimento por foto não está configurado…"), inclusive em 5xx; senão a
 *   frase do status ou o `fallback` da tela;
 * - detalhe de ferramenta do chat (`[CATEGORIA] …`): só a mensagem, sem etiqueta nem dica;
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
    if (isReadable(error.message)) return error.message;
    if (status === 502 || status === 503 || status === 504)
      return NETWORK_ERROR_TEXT['server-down'];
    if (status >= 500) return STATUS_TEXT[500];
    if (status === 403 || status === 404 || status === 429) return STATUS_TEXT[status];
    return fallback;
  }

  if (error instanceof Error && isReadable(error.message)) return error.message;
  if (typeof error === 'string') {
    const detail = toolErrorDetail(error);
    if (detail !== null) return detail;
    // Texto solto segue a mesma regra.
    if (isReadable(error)) return error.trim();
  }
  return fallback;
}
