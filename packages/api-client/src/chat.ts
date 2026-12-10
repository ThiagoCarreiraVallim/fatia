/**
 * Contrato do chat com IA hospedada — épica #247, com estado no agente (ADR 023).
 *
 * O caminho é `PWA → proxy do Next → NestJS /api/chat → apps/agent`. Cada camada
 * repassa o SSE sem bufferizar; este arquivo é o **único** lugar onde o formato
 * está escrito do lado do cliente.
 *
 * O fio é o vocabulário nativo do LangGraph — `messages`, `updates`,
 * `messages/complete` —, mais os eventos próprios do Fatia (`start`, `catalog`,
 * `usage`, `plan`, `artifact`, `context`, `validation`, `persisted`,
 * `error`, `done`). É o par `{ event, data }` que o
 * `useLangGraphRuntime` do assistant-ui consome direto; por isso `streamChat`
 * **não** traduz nada: só recorta quadros. Ver `apps/agent/.../chat/events.py`.
 *
 * Mora em `@fatia/api-client`, e não no PWA, pelo motivo da #157: quando o tipo
 * do cliente e o que o serviço devolve são declarados em lugares diferentes, a
 * divergência aparece como bug de tela em vez de erro de compilação.
 */

import type { ApiTransport } from './transport';
import { apiFetch, askTransportOnUnauthorized, getConfiguredTransport } from './http';
import { networkErrorKind } from './errors';

/**
 * Códigos de erro do chat, pelo lugar onde nascem.
 *
 * Os `AI_*` do provedor são os `code` de `apps/agent/.../providers/errors.py`, e
 * os `MCP_*` os de `chat/errors.py`, que o NestJS repassa sem traduzir. Código
 * que não está aqui vira `AI_UNKNOWN_ERROR` — ver `erroDoChat`.
 */
export type ChatErrorCode =
  // Agente → provedor de IA.
  | 'AI_PROVIDER_ERROR'
  | 'AI_PROVIDER_NOT_CONFIGURED'
  | 'AI_MODEL_NOT_ALLOWED'
  | 'AI_ENDPOINT_NOT_ALLOWED'
  | 'AI_PROVIDER_TIMEOUT'
  | 'AI_PROVIDER_UNREACHABLE'
  | 'AI_PROVIDER_REFUSED'
  | 'AI_RESPONSE_UNPARSEABLE'
  | 'AI_RESPONSE_TRUNCATED'
  // Agente → `/mcp` do NestJS.
  | 'MCP_NOT_CONFIGURED'
  | 'MCP_UNAUTHENTICATED'
  | 'MCP_UNAUTHORIZED'
  | 'MCP_UNREACHABLE'
  | 'MCP_TIMEOUT'
  | 'MCP_REFUSED'
  | 'MCP_RESPONSE_UNPARSEABLE'
  // Agente: falha nossa dentro do turno (banco do estado da conversa, defeito).
  | 'AGENT_INTERNAL_ERROR'
  // NestJS.
  | 'AI_PLAN_REQUIRED'
  | 'AI_CONSENT_REQUIRED'
  | 'AI_QUOTA_EXCEEDED'
  | 'AGENT_STREAM_INTERRUPTED'
  | 'CHAT_INTERNAL_ERROR'
  | 'CHAT_RESUME_MISMATCH'
  | 'CHAT_RUN_IN_PROGRESS'
  | 'CHAT_NOTHING_TO_RESUME'
  // Cliente: falhas de antes de qualquer resposta do servidor.
  | 'AI_NETWORK_ERROR'
  | 'AI_UNAUTHORIZED'
  | 'AI_UNKNOWN_ERROR';

export interface ChatStreamError {
  code: ChatErrorCode;
  /** ISO 8601 — só em `AI_QUOTA_EXCEEDED`, é quando a cota volta. */
  resetsAt?: string;
}

/** Um quadro do SSE, cru: o `data` é o JSON do modo de stream, sem tradução. */
export interface ChatStreamFrame {
  event: string;
  data: unknown;
  /**
   * O número do evento na resposta (`id:` do SSE, ADR 035). É o cursor da
   * reconexão: `GET …/live?after=<id>` reenvia só o que veio depois.
   */
  id?: number;
}

/**
 * Uma foto do turno. Só JPEG, recodificado no aparelho — é a recodificação que
 * tira o EXIF antes de a foto sair (ADR 020). Nada dela é gravado.
 */
export interface ChatPhoto {
  mediaType: 'image/jpeg';
  /** Base64 sem o prefixo `data:`. */
  data: string;
}

/** Um turno: mensagem nova **ou** a resposta a uma pausa. */
export type ChatTurnRequest = {
  /** Gerado pelo PWA na primeira mensagem. É o endereço da conversa. */
  conversationId: string;
  /**
   * O agente de uma conversa nova (Fase 7c): o id da comunidade, ou `null` para
   * o assistente da Fatia. Ausente é o padrão (a comunidade do assento). Numa
   * conversa que já existe, a API usa o que foi gravado quando ela nasceu.
   */
  agentGroupId?: string | null;
} & (
  | {
      message: string;
      resume?: undefined;
      /** Fotos já guardadas no bucket (ADR 046): os ids de `uploadChatPhoto`. */
      photoIds?: string[];
      /** O caminho antigo, em base64, que não fica guardado (ADR 020). */
      photos?: ChatPhoto[];
    }
  | { message?: undefined; resume: { interruptId: string; value: unknown } }
);

/** Um campo do formulário de `ask_user`. Quem escreve é o modelo — ver `normalizarCampos`. */
export interface ChatAskField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'boolean';
  required?: boolean;
  options?: string[];
}

/** Uma escrita que espera a pessoa aprovar (ADR 022). */
export interface ChatConfirmAction {
  kind: 'confirm';
  toolCallId: string;
  tool: string;
  title: string;
  prompt: string;
  /** Inteiros: é o que a pessoa lê para decidir, e é o que executa se ela aprovar. */
  arguments: Record<string, unknown>;
}

/** Uma pergunta do agente, com o formulário que ela pede. */
export interface ChatQuestionAction {
  kind: 'question';
  toolCallId: string;
  messageId: string;
  prompt: string;
  fields: ChatAskField[];
}

/** A primeira busca na web, esperando o aceite (#384). Só a `query` sai, se a pessoa aceitar. */
export interface ChatWebConsentAction {
  kind: 'web_consent';
  toolCallId: string;
  tool: 'web_search';
  prompt: string;
  query: string;
}

/** O `value` de uma pausa do grafo (`__interrupt__`). */
export interface ChatInterruptValue {
  kind: 'confirm' | 'question' | 'continue' | 'web_consent';
  prompt: string;
  actions: (ChatConfirmAction | ChatQuestionAction | ChatWebConsentAction)[];
  /** Só em `continue`: o que já foi feito, para decidir sem adivinhar. */
  summary?: string;
  /** Só em `continue`: quantas consultas o turno já fez ("Já consultei N coisas"). */
  count?: number;
}

/** A resposta a uma pausa, no formato que o `portao` do agente lê. */
export type ChatResumeValue =
  | { approvals: Record<string, boolean>; answers?: Record<string, unknown> }
  | { answers: Record<string, unknown>; approvals?: Record<string, boolean> }
  | boolean
  | string;

/**
 * Falha de configuração da instância. Mesmo texto para os códigos que a
 * produzem: para quem conversa, todos pedem a mesma coisa (nada) e revelariam
 * infraestrutura de graça. Quem opera distingue pelo `code`, no log do agente.
 */
const CONFIGURACAO =
  'O assistente não está disponível neste app. O resto do Fatia funciona normalmente.';

/**
 * O provedor não entregou a resposta. O 429 do provedor (`AI_PROVIDER_REFUSED`)
 * entra aqui e **não** vira cota: quem conversa não estourou limite nenhum.
 */
const PROVEDOR_FALHOU =
  'O assistente não conseguiu responder agora. Tente de novo em alguns minutos.';

const DADOS_FORA = 'Não consegui consultar seus dados agora. Tente de novo em instantes.';

const SESSAO = 'Sua sessão expirou. Entre de novo para continuar a conversa.';

/**
 * Texto que o usuário lê, um por código. Tabela e não `switch`:
 * `Record<ChatErrorCode, string>` é o que faz código novo sem cópia virar `tsc`
 * vermelho, e é dela que sai o conjunto aceito no parse.
 */
const TEXTOS: Record<ChatErrorCode, string> = {
  AI_PROVIDER_NOT_CONFIGURED: CONFIGURACAO,
  AI_MODEL_NOT_ALLOWED: CONFIGURACAO,
  AI_ENDPOINT_NOT_ALLOWED: CONFIGURACAO,
  MCP_NOT_CONFIGURED: CONFIGURACAO,
  AI_PROVIDER_ERROR: PROVEDOR_FALHOU,
  AI_PROVIDER_UNREACHABLE: PROVEDOR_FALHOU,
  AI_PROVIDER_REFUSED: PROVEDOR_FALHOU,
  AI_PROVIDER_TIMEOUT: 'O assistente demorou demais para responder. Tente enviar de novo.',
  AI_RESPONSE_UNPARSEABLE: 'O assistente se enrolou nesta resposta. Tente enviar de novo.',
  AI_RESPONSE_TRUNCATED:
    'A resposta ficou longa demais e foi cortada. Tente uma pergunta mais específica.',
  MCP_UNREACHABLE: DADOS_FORA,
  MCP_TIMEOUT: DADOS_FORA,
  MCP_REFUSED: DADOS_FORA,
  MCP_RESPONSE_UNPARSEABLE: DADOS_FORA,
  MCP_UNAUTHENTICATED: SESSAO,
  MCP_UNAUTHORIZED: SESSAO,
  AI_UNAUTHORIZED: SESSAO,
  AI_PLAN_REQUIRED:
    'O chat com a IA do Fatia faz parte do plano PRO. O registro manual e a sua própria IA pelo MCP continuam livres.',
  AI_CONSENT_REQUIRED:
    'Antes da primeira conversa, leia para onde vão as mensagens e dê o aceite para continuar.',
  AI_QUOTA_EXCEEDED: 'Você chegou ao limite de uso do assistente por hoje. Ele volta amanhã.',
  AGENT_STREAM_INTERRUPTED: 'A resposta foi interrompida antes de terminar. Tente enviar de novo.',
  AI_NETWORK_ERROR: 'A conexão caiu no meio da resposta. O que já chegou continua acima.',
  CHAT_RESUME_MISMATCH:
    'Esta conversa mudou desde que a pergunta apareceu. Recarregue para ver o que ela espera agora.',
  CHAT_NOTHING_TO_RESUME:
    'Esta conversa não está mais esperando resposta. Recarregue para ver como ela ficou.',
  CHAT_RUN_IN_PROGRESS:
    'Esta conversa ainda está terminando a resposta anterior. Espere um instante e envie de novo.',
  CHAT_INTERNAL_ERROR: 'Algo deu errado nesta resposta. Tente enviar de novo.',
  AGENT_INTERNAL_ERROR: 'O assistente teve um problema nesta resposta. Tente enviar de novo.',
  AI_UNKNOWN_ERROR: 'Algo deu errado nesta resposta. Tente enviar de novo.',
};

/** Todos os códigos conhecidos, na ordem da tabela. */
export const CHAT_ERROR_CODES = Object.keys(TEXTOS) as ChatErrorCode[];

const CODIGOS: ReadonlySet<string> = new Set<string>(CHAT_ERROR_CODES);

/**
 * `resetsAt` na cópia do aluno é data legível, não ISO. Data impossível não pode
 * derrubar o balão de erro — aí a frase cai na versão sem horário.
 */
function quandoVolta(resetsAt: string): string | null {
  const data = new Date(resetsAt);
  if (Number.isNaN(data.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

export function textoDeErroDoChat(error: ChatStreamError): string {
  if (error.code === 'AI_QUOTA_EXCEEDED' && error.resetsAt) {
    const volta = quandoVolta(error.resetsAt);
    if (volta) return `Você chegou ao limite de uso do assistente por hoje. Ele volta em ${volta}.`;
  }
  return TEXTOS[error.code];
}

function isRecord(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor.length > 0 ? valor : undefined;
}

/**
 * O `data` de um evento `error` (ou o corpo de uma recusa) → erro tipado.
 *
 * A `message` do servidor **fica de fora**: ela é para quem lê o log, e carrega
 * endpoint, `AI_BASE_URL`, modelo e host do subprocessador (#136). Por isso
 * `ChatStreamError` nem tem o campo — mostrar de novo custa `tsc` vermelho.
 */
export function erroDoChat(dados: unknown): ChatStreamError {
  const corpo = isRecord(dados) ? dados : {};
  const bruto = texto(corpo.code);
  const code: ChatErrorCode =
    bruto && CODIGOS.has(bruto) ? (bruto as ChatErrorCode) : 'AI_UNKNOWN_ERROR';
  const error: ChatStreamError = { code };
  const resetsAt = texto(corpo.resetsAt);
  if (resetsAt) error.resetsAt = resetsAt;
  return error;
}

/**
 * Recorta quadros completos de um buffer de SSE. Um chunk da rede não respeita
 * fronteira de quadro: só o que terminou em linha em branco sai daqui.
 */
export function recortarQuadros(buffer: string): { quadros: string[]; resto: string } {
  const normalizado = buffer.replace(/\r\n/g, '\n');
  const partes = normalizado.split('\n\n');
  const resto = partes.pop() ?? '';
  return { quadros: partes.filter((q) => q.trim().length > 0), resto };
}

/**
 * Um quadro cru → `{ event, data }`, ou `null` para comentário e JSON quebrado.
 *
 * 🔴 Quem nomeia o quadro é a linha `event:`, **não** o corpo. Em `messages` o
 * `data` é uma lista de dois elementos, e procurar `type` dentro do JSON
 * descartaria justamente o texto da resposta.
 */
export function parseQuadro(quadro: string): ChatStreamFrame | null {
  let nome = 'message';
  let id: number | undefined;
  const dados: string[] = [];
  for (const linha of quadro.split('\n')) {
    if (linha.startsWith(':')) continue;
    const sep = linha.indexOf(':');
    const campo = sep === -1 ? linha : linha.slice(0, sep);
    const valor = sep === -1 ? '' : linha.slice(sep + 1).replace(/^ /, '');
    if (campo === 'event') nome = valor;
    else if (campo === 'data') dados.push(valor);
    else if (campo === 'id' && /^\d+$/.test(valor)) id = Number(valor);
  }
  if (dados.length === 0) return null;
  try {
    const frame: ChatStreamFrame = { event: nome, data: JSON.parse(dados.join('\n')) as unknown };
    if (id !== undefined) frame.id = id;
    return frame;
  } catch {
    return null;
  }
}

async function erroDeResposta(res: Response): Promise<ChatStreamError> {
  if (res.status === 401) return { code: 'AI_UNAUTHORIZED' };
  const corpo: unknown = await res.json().catch(() => null);
  const erro = erroDoChat(corpo);
  if (erro.code !== 'AI_UNKNOWN_ERROR') return erro;
  // Sem código nomeado, o status ainda distingue cota (429) de provedor fora.
  if (res.status === 402) return { code: 'AI_PLAN_REQUIRED' };
  if (res.status === 429) return { code: 'AI_QUOTA_EXCEEDED' };
  if (res.status === 503 || res.status === 504) return { code: 'AI_PROVIDER_UNREACHABLE' };
  return erro;
}

/** Erro como quadros: o consumidor tem um caminho só de término, sempre com `done`. */
function* comoQuadros(error: ChatStreamError): Generator<ChatStreamFrame> {
  yield { event: 'error', data: error };
  yield { event: 'done', data: { status: 'error' } };
}

export interface StreamChatInit {
  signal?: AbortSignal;
}

/** Quantas vezes a reconexão pelo `live` tenta antes de dar a queda como queda. */
const RECONEXOES = 3;
const ESPERA_DA_RECONEXAO_MS = [500, 1500, 4000];

type Abertura = { ok: true; res: Response } | { ok: false; frames: ChatStreamFrame[]; busy?: true };

/**
 * As esperas antes de tentar de novo quando a conversa ainda está ocupada (409
 * `CHAT_RUN_IN_PROGRESS`): a parada que a pessoa pediu ainda está fechando no servidor, ou a
 * fila mandou a próxima um instante cedo demais. Depois da última, desiste com o erro nomeado.
 */
const ESPERAS_DA_CONVERSA_OCUPADA_MS = [500, 1000, 2000, 4000];

async function openStream(
  path: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
): Promise<Abertura | null> {
  const transport: ApiTransport = getConfiguredTransport();
  // O 401 segue a regra do `apiFetch` (#557): o transporte renova e pede para refazer, uma vez.
  for (let attempt = 1; ; attempt += 1) {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'text/event-stream');
    let extra: HeadersInit | undefined;
    try {
      extra = await transport.headers?.(path);
    } catch (err) {
      // A renovação do token caiu por rede: é erro de rede da conversa, não sessão expirada.
      if (networkErrorKind(err))
        return { ok: false, frames: [...comoQuadros({ code: 'AI_NETWORK_ERROR' })] };
      throw err;
    }
    if (extra) new Headers(extra).forEach((valor, chave) => headers.set(chave, valor));
    const doFetch = transport.streamFetch ?? transport.fetch ?? fetch;
    let res: Response;
    try {
      res = await doFetch(transport.resolveUrl(path), {
        ...transport.requestInit?.(),
        ...init,
        headers,
        signal,
      });
    } catch {
      if (signal?.aborted) return null;
      return { ok: false, frames: [...comoQuadros({ code: 'AI_NETWORK_ERROR' })] };
    }
    if (res.status === 204) return { ok: false, frames: [] };
    if (res.ok && res.body) return { ok: true, res };

    const error = await erroDeResposta(res);
    if (error.code === 'CHAT_RUN_IN_PROGRESS') {
      return { ok: false, busy: true, frames: [...comoQuadros(error)] };
    }
    if (error.code === 'AI_UNAUTHORIZED') {
      let decision;
      try {
        decision = await askTransportOnUnauthorized(transport, {
          path,
          body: null,
          attempt,
          authorization: headers.get('Authorization'),
        });
      } catch (err) {
        if (networkErrorKind(err)) {
          return { ok: false, frames: [...comoQuadros({ code: 'AI_NETWORK_ERROR' })] };
        }
        throw err;
      }
      if (decision === 'retry' && attempt === 1 && !signal?.aborted) continue;
    }
    return { ok: false, frames: [...comoQuadros(error)] };
  }
}

/** Os quadros de um corpo SSE. **Lança** se a conexão cair no meio. */
async function* lerQuadros(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatStreamFrame> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { quadros, resto } = recortarQuadros(buffer);
    buffer = resto;
    for (const quadro of quadros) {
      const evento = parseQuadro(quadro);
      if (evento) yield evento;
    }
  }
  const ultimo = parseQuadro(buffer);
  if (ultimo) yield ultimo;
}

/**
 * Lê uma resposta até o `done`, reconectando pelo `live` se a conexão cair.
 *
 * O turno roda no servidor independente desta conexão (ADR 035): perder o
 * socket no meio não perde a resposta. A reconexão pede só o que veio depois
 * do último número recebido, então nada aparece duas vezes na tela.
 */
async function* acompanhar(
  conversationId: string,
  primeira: Response,
  signal: AbortSignal | undefined,
): AsyncGenerator<ChatStreamFrame> {
  let ultimo = 0;
  let body: ReadableStream<Uint8Array> | null = primeira.body;
  for (let tentativa = 0; ; tentativa++) {
    let terminou = false;
    if (body) {
      try {
        for await (const frame of lerQuadros(body)) {
          if (frame.id !== undefined) ultimo = frame.id;
          if (frame.event === 'done') terminou = true;
          yield frame;
        }
      } catch {
        if (signal?.aborted) return;
      }
    }
    if (terminou || signal?.aborted) return;
    if (tentativa >= RECONEXOES) {
      // Queda no meio do stream: o que já chegou fica na tela, e o erro diz isso.
      yield* comoQuadros({ code: 'AI_NETWORK_ERROR' });
      return;
    }
    await esperar(ESPERA_DA_RECONEXAO_MS[tentativa] ?? 4000, signal);
    if (signal?.aborted) return;
    const aberto = await openStream(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/live?after=${ultimo}`,
      { method: 'GET' },
      signal,
    );
    if (aberto === null) return;
    if (!aberto.ok) {
      // 204: o turno não está mais no servidor (reinício) e o fim não chegou.
      yield* aberto.frames.length ? aberto.frames : comoQuadros({ code: 'AI_NETWORK_ERROR' });
      return;
    }
    body = aberto.res.body;
  }
}

function esperar(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * Envia um turno e emite os quadros do SSE conforme chegam.
 *
 * **Não usa `apiFetch`** de propósito: aquele caminho lê `res.json()` de uma vez
 * e tem teto de tempo por requisição, e os dois matariam o streaming.
 *
 * **Nunca lança por falha de rede ou status**: emite `error` + `done` e termina.
 * Um chat que estoura exceção deixa a tela travada.
 */
export async function* streamChat(
  body: ChatTurnRequest,
  init: StreamChatInit = {},
): AsyncGenerator<ChatStreamFrame> {
  const abrir = () =>
    openStream(
      '/api/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      init.signal,
    );
  let aberto = await abrir();
  for (const espera of ESPERAS_DA_CONVERSA_OCUPADA_MS) {
    if (aberto === null || aberto.ok || !aberto.busy) break;
    await esperar(espera, init.signal);
    if (init.signal?.aborted) return;
    aberto = await abrir();
  }
  if (aberto === null) return;
  if (!aberto.ok) {
    yield* aberto.frames;
    return;
  }
  yield* acompanhar(body.conversationId, aberto.res, init.signal);
}

/**
 * Volta a uma resposta que ainda corre no servidor (ADR 035): F5, outra aba, o
 * app saindo do segundo plano. Reenvia o que veio depois de `after` e segue ao
 * vivo até o `done`. Sem resposta rodando, termina sem emitir nada.
 */
export async function* joinChatRun(
  conversationId: string,
  init: StreamChatInit & { after?: number } = {},
): AsyncGenerator<ChatStreamFrame> {
  const aberto = await openStream(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}/live?after=${init.after ?? 0}`,
    { method: 'GET' },
    init.signal,
  );
  if (aberto === null) return;
  if (!aberto.ok) {
    yield* aberto.frames;
    return;
  }
  yield* acompanhar(conversationId, aberto.res, init.signal);
}

/** Para a resposta em andamento — no servidor, e não só nesta tela. */
export function stopChatRun(conversationId: string): Promise<void> {
  return apiFetch(`/api/chat/conversations/${encodeURIComponent(conversationId)}/stop`, {
    method: 'POST',
  });
}

// ---------------------------------------------------------------- conversas

/**
 * O que a conversa está fazendo agora, para o botão da IA e o menu (ADR 040):
 * `thinking` = tem resposta correndo no servidor; `waiting` = parou numa pausa
 * (confirmação ou pergunta) que só a pessoa destrava; `idle` = nada pendente.
 */
export type ChatConversationState = 'idle' | 'thinking' | 'waiting';

export interface ChatConversationSummary {
  id: string;
  title: string | null;
  /** Ausente em API antiga: trate como `idle`. */
  state?: ChatConversationState;
  /** A comunidade cujo agente conduz a conversa; `null` é o assistente da Fatia. */
  agentGroupId?: string | null;
  /** A última fala, em uma linha (#384). Ausente em API antiga. */
  preview?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Quanto um turno do assistente demorou e consumiu, como o agente mediu.
 *
 * Chega no `done` (só as durações) e volta gravado na mensagem. Cada campo pode
 * faltar: um turno parado não tem `done` do agente, e um turno em que nada
 * apareceu na tela não tem primeiro caractere.
 */
export interface ChatTurnTiming {
  /** Do começo do turno ao `done`, em ms. */
  durationMs: number;
  /** Até o primeiro caractere visível, em ms. */
  ttftMs: number;
  /** Somado entre os modelos do turno. Ausente quando alguma parte não foi medida. */
  usage: { inputUnits: number; outputUnits: number };
}

/** Uma linha de `Message`, como `GET /chat/conversations/:id` devolve. */
export interface ChatHistoryMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Só o nome de cada tool: os argumentos já estão no domínio de destino. */
  tools: { name: string }[] | null;
  metadata:
    | ({
        /** `stopped`: a pessoa parou a resposta no meio. O texto é o que tinha chegado. */
        status?: 'completed' | 'interrupted' | 'error' | 'resolved' | 'stopped';
        interrupt?: { id: string; value: ChatInterruptValue };
        /**
         * Na fala da pessoa: quantas fotos foram com ela pelo caminho antigo, que
         * não guarda a foto (ADR 020). As guardadas vêm em `photos` da mensagem.
         */
        photos?: number;
        /** As tools pedidas neste turno, com o id que as liga ao desfecho. */
        toolCalls?: { id: string; name: string }[];
        /**
         * Desfecho de cada tool, sem o resultado. Pode ser de chamada de um turno
         * anterior: a escrita confirmada roda na retomada.
         */
        toolResults?: { id: string; status: 'success' | 'error'; errorText?: string }[];
        /** `toolCallId` → o cartão da tool, como chegou ao vivo. */
        artifacts?: Record<string, ChatArtifact>;
      } & Partial<ChatTurnTiming>)
    | null;
  runId: string | null;
  review: 'like' | 'dislike' | null;
  createdAt: string;
  /**
   * As fotos que a pessoa mandou nesta mensagem, guardadas no bucket (ADR 046).
   * A URL é assinada e vence em minutos: quem precisa de novo relê a conversa.
   */
  photos?: ChatHistoryPhoto[];
}

export interface ChatHistoryPhoto {
  id: string;
  url: string | null;
  width: number | null;
  height: number | null;
}

/**
 * Sobe uma foto do chat (ADR 046): pede a URL, manda o corpo direto ao bucket e
 * confirma. Devolve o id que vai em `photoIds`. O `put` é do app, como no
 * `uploadMedia`: o corpo não passa pela API.
 */
export async function uploadChatPhoto(
  input: { mime: string; bytes: number },
  put: (url: string, headers: Record<string, string>) => Promise<{ ok: boolean; status: number }>,
): Promise<ChatHistoryPhoto> {
  const ticket = await apiFetch<{
    fileId: string;
    uploadUrl: string;
    headers: Record<string, string>;
  }>('/api/media/chat-photos', { method: 'POST', body: JSON.stringify(input) });
  const res = await put(ticket.uploadUrl, ticket.headers);
  if (!res.ok) throw new Error(`O envio da foto falhou (${res.status}).`);
  const view = await apiFetch<ChatHistoryPhoto>(`/api/media/${ticket.fileId}/confirm`, {
    method: 'POST',
  });
  return view;
}

export interface ChatConversation extends ChatConversationSummary {
  messages: ChatHistoryMessage[];
  /**
   * Nome e avatar do agente da comunidade, para o cabeçalho. `null` também
   * quando a pessoa saiu da comunidade ou o dono desligou o agente: a conversa
   * segue com o assistente da Fatia.
   */
  agent?: ChatAgentHeader | null;
  /** Uma resposta ainda corre no servidor: a tela assina `joinChatRun` (ADR 035). */
  running?: boolean;
}

export interface ChatAgentHeader {
  groupId: string;
  name: string;
  avatarUrl: string | null;
}

/** Um agente que a pessoa pode escolher numa conversa nova. */
export interface ChatAgentOption extends ChatAgentHeader {
  communityName: string;
}

export interface ChatAgents {
  /** O agente da comunidade que paga o assento, se ligado; `null` é o da Fatia. */
  defaultGroupId: string | null;
  agents: ChatAgentOption[];
}

/** Nome do assistente da Fatia, quando a conversa não é com o agente de uma comunidade. */
export const FATIA_AGENT_NAME = 'Fatia';

export function listChatAgents(): Promise<ChatAgents> {
  return apiFetch('/api/chat/agents');
}

export type ChatReviewReason =
  'incorrect' | 'incomplete' | 'did_not_follow' | 'wrong_data' | 'slow' | 'other';

export interface ChatFeedback {
  review: 'like' | 'dislike' | null;
  reasons?: ChatReviewReason[];
  note?: string;
}

/**
 * Por que a IA hospedada está (ou não) liberada para esta pessoa (ADR 024):
 * `plan_required` = a instância tem a função, e ela é do plano PRO.
 */
export type AiAccessReason = 'ok' | 'plan_required' | 'not_configured';

/** O chat existe nesta instância, o que ele sabe fazer e se esta pessoa pode usar. */
export interface ChatAvailability {
  available: boolean;
  photos: boolean;
  dictation: boolean;
  allowed: boolean;
  reason: AiAccessReason;
}

export function getChatAvailability(): Promise<ChatAvailability> {
  return apiFetch('/api/chat/availability');
}

/**
 * O ditado: o áudio gravado vira texto para o campo de mensagem. **Não envia
 * nada** — quem decide mandar é a pessoa, depois de ler.
 */
export function transcribeAudio(audio: Blob): Promise<{ text: string }> {
  return apiFetch('/api/chat/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': audio.type || 'audio/webm' },
    body: audio,
    // O teto padrão do transporte é o de uma leitura; transcrição no gateway
    // leva segundos por minuto de áudio.
    timeoutMs: 60_000,
  });
}

export interface ListConversationsOptions {
  q?: string;
  state?: ChatConversationState;
  limit?: number;
}

/**
 * As conversas da pessoa, mais recentes primeiro. Aceita a busca como texto
 * (forma antiga) ou as opções do menu da IA (`state`, `limit`).
 */
export function listConversations(
  opts?: string | ListConversationsOptions,
): Promise<ChatConversationSummary[]> {
  const o: ListConversationsOptions = typeof opts === 'string' ? { q: opts } : (opts ?? {});
  const params = new URLSearchParams();
  const term = o.q?.trim();
  if (term) params.set('q', term);
  if (o.state) params.set('state', o.state);
  if (o.limit !== undefined) params.set('limit', String(o.limit));
  const qs = params.toString();
  return apiFetch(`/api/chat/conversations${qs ? `?${qs}` : ''}`);
}

/** Quantas conversas esperam a pessoa: o selo do botão da IA. */
export function getPendingConversationsCount(): Promise<{ waiting: number; thinking: number }> {
  return apiFetch('/api/chat/conversations/pending-count');
}

export function getConversation(id: string): Promise<ChatConversation> {
  return apiFetch(`/api/chat/conversations/${encodeURIComponent(id)}`);
}

export function renameConversation(
  id: string,
  title: string,
): Promise<{ id: string; title: string }> {
  return apiFetch(`/api/chat/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
}

export function deleteConversation(id: string): Promise<void> {
  return apiFetch(`/api/chat/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function sendChatFeedback(
  conversationId: string,
  messageId: string,
  feedback: ChatFeedback,
): Promise<void> {
  return apiFetch(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/feedback`,
    { method: 'PATCH', body: JSON.stringify(feedback) },
  );
}

// ---------------------------------------------------------------- plano e artefatos

/** Um passo do plano que o agente anuncia no evento `plan` — o plano inteiro a cada mudança. */
export interface ChatPlanStep {
  id: string;
  title: string;
  status: 'pending' | 'running' | 'done';
}

type ChatArtifactBase = { toolCallId: string; label?: string };

/**
 * A carga tipada de uma tool (evento `artifact`), pendurada no cartão dela pelo
 * `toolCallId`. Os formatos são a lista fechada de `apps/agent/.../chat/artefatos.py`.
 *
 * Chega ao vivo pelo evento e volta gravado em `Message.metadata.artifacts`, para o
 * cartão reaparecer depois de um F5 (ver `docs/DATA_RETENTION.md`).
 */
export type ChatArtifact =
  | (ChatArtifactBase & {
      kind: 'metric';
      value: number;
      unit?: string;
      target?: { min?: number | null; max?: number | null };
      breakdown?: { label: string; value: number; unit?: string }[];
    })
  | (ChatArtifactBase & {
      kind: 'timeline';
      unit?: string;
      delta?: number | null;
      events: { date: string; value: number }[];
    })
  | (ChatArtifactBase & {
      kind: 'report';
      columns: string[];
      rows: (string | number | null)[][];
    })
  | (ChatArtifactBase & {
      kind: 'comparison';
      items: { label: string; value: number | string; before?: number | string; unit?: string }[];
    })
  // Os formatos da prancha IA-Cartoes (#384).
  | (ChatArtifactBase & {
      kind: 'bars';
      unit?: string;
      average?: number;
      goal?: number;
      bars: { label: string; value: number; reached?: boolean }[];
    })
  | (ChatArtifactBase & {
      kind: 'list';
      items: { title: string; detail?: string; value?: number | string; unit?: string }[];
      total?: string;
    })
  | (ChatArtifactBase & {
      kind: 'range';
      rows: {
        label: string;
        value: number;
        min?: number | null;
        max?: number | null;
        unit?: string;
      }[];
    })
  | (ChatArtifactBase & {
      kind: 'progress';
      items: { title: string; percent: number; detail?: string; status?: string }[];
    })
  | (ChatArtifactBase & {
      kind: 'scoreboard';
      entries: { position: number; name: string; value: number; unit?: string; you?: boolean }[];
    })
  | (ChatArtifactBase & {
      kind: 'badges';
      badges: { title: string; unlocked: boolean }[];
      unlocked: number;
      total: number;
    })
  | (ChatArtifactBase & { kind: 'instructions'; steps: string[]; videoUrl?: string })
  | (ChatArtifactBase & { kind: 'file'; url: string; filename: string; expiresAt: string })
  // Os que nascem no agente: as fontes da busca e o botão das ações só do app.
  | (ChatArtifactBase & {
      kind: 'sources';
      query?: string;
      sources: { title: string; url: string; domain: string }[];
    })
  | (ChatArtifactBase & {
      kind: 'app_only';
      tool: string;
      title?: string;
      params: Record<string, string>;
    })
  // "Gravado", com Desfazer: o `/mcp` o devolve na gravação automática (#385, ADR 039).
  | (ChatArtifactBase & {
      kind: 'saved';
      at: string;
      lines: { label: string; before?: string; after: string }[];
      undoable?: boolean;
      /** O id do Desfazer (`POST /chat/auto-writes/:id/undo`). */
      autoWriteId?: string;
    });

// ---------------------------------------------------------------- memória e cota

/** O que o assistente guardou sobre a pessoa, a pedido dela (`save_memory`). */
export interface ChatMemory {
  id: string;
  content: string;
  /** Preferência, rotina, treino ou hábito (#385). `null` nas antigas. */
  category: import('./ai-settings').MemoryCategory | null;
  createdAt: string;
}

/**
 * A cota de IA do dia. `limitMicros: null` quando a instância não tem teto por
 * pessoa — o medidor não aparece. `allowed` é a mesma decisão que barra o envio.
 */
export interface ChatQuota {
  spentMicros: number;
  limitMicros: number | null;
  usedRatio: number | null;
  resetsAt: string;
  allowed: boolean;
}

export function listChatMemories(): Promise<ChatMemory[]> {
  return apiFetch('/api/chat/memories');
}

export function deleteChatMemory(id: string): Promise<void> {
  return apiFetch(`/api/chat/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getChatQuota(): Promise<ChatQuota> {
  return apiFetch('/api/chat/quota');
}

// ---------------------------------------------------------------- cartão de confirmação

/** Uma linha do resumo de uma escrita pausada: "Refeição: Almoço". */
export interface ChatActionPreviewLine {
  rotulo: string;
  valor: string;
}

/**
 * O que a escrita pausada vai fazer, em português, montado pela API a partir da
 * chamada exata que está no checkpoint. `valida: false` quando a própria tool
 * recusaria os argumentos: aí o cartão não deixa confirmar.
 */
export type ChatActionPreview =
  | { valida: true; linhas: ChatActionPreviewLine[] }
  | { valida: false; linhas: ChatActionPreviewLine[]; problema: string };

export function previewChatAction(
  tool: string,
  argumentos: Record<string, unknown>,
): Promise<ChatActionPreview> {
  return apiFetch('/api/chat/preview', {
    method: 'POST',
    body: JSON.stringify({ tool, arguments: argumentos }),
  });
}

/** Nome da tool → título em português, para rotular o histórico depois de um F5. */
export function listChatToolTitles(): Promise<Record<string, string>> {
  return apiFetch('/api/chat/tools');
}

/**
 * O texto do botão "Continuar" depois de um corte (#385). A API reconhece este texto e conta o turno
 * como a mesma resposta da pessoa no teto de gravações automáticas — mantenha igual ao
 * `CHAT_CONTINUE_MESSAGE` de `apps/api/src/chat/dto/chat.dto.ts`.
 */
export const CHAT_CONTINUE_MESSAGE = 'Continue de onde parou.';
