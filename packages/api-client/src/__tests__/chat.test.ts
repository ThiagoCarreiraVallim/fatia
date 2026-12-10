import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient, resetApiClient } from '../http';
import type { ApiTransport } from '../transport';
import {
  CHAT_ERROR_CODES,
  erroDoChat,
  parseQuadro,
  recortarQuadros,
  joinChatRun,
  stopChatRun,
  streamChat,
  textoDeErroDoChat,
  type ChatStreamFrame,
} from '../chat';

const fetchMock = vi.fn();

function configure(overrides: Partial<ApiTransport> = {}) {
  configureApiClient({
    resolveUrl: (path) => `/api/proxy${path.slice('/api'.length)}`,
    fetch: fetchMock as unknown as typeof fetch,
    ...overrides,
  });
}

/** Resposta SSE cujos pedaços chegam **exatamente** como listados. */
function sse(pedacos: string[], init: ResponseInit = {}): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const pedaco of pedacos) controller.enqueue(encoder.encode(pedaco));
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
    ...init,
  });
}

async function coletar(gen: AsyncGenerator<ChatStreamFrame>): Promise<ChatStreamFrame[]> {
  const eventos: ChatStreamFrame[] = [];
  for await (const evento of gen) eventos.push(evento);
  return eventos;
}

const CONVERSA = '3f1c9a52-6b1e-4d8a-9c2f-0a5e7b3d1c44';

afterEach(() => {
  resetApiClient();
  fetchMock.mockReset();
});

describe('recortarQuadros', () => {
  it('só devolve quadro terminado, e guarda o resto', () => {
    const { quadros, resto } = recortarQuadros('event: done\ndata: {}\n\nevent: mess');
    expect(quadros).toEqual(['event: done\ndata: {}']);
    expect(resto).toBe('event: mess');
  });

  it('aceita CRLF, que é o que proxy reverso costuma entregar', () => {
    const { quadros } = recortarQuadros('event: done\r\ndata: {}\r\n\r\n');
    expect(quadros).toEqual(['event: done\ndata: {}']);
  });
});

describe('parseQuadro', () => {
  it('ignora o comentário que a API manda para abrir o stream', () => {
    expect(parseQuadro(': aberto')).toBeNull();
  });

  it('ignora JSON quebrado em vez de derrubar a conversa', () => {
    expect(parseQuadro('event: messages\ndata: {nao')).toBeNull();
  });

  /**
   * O `data` de `messages` é uma LISTA, e é o formato que o runtime do
   * assistant-ui desserializa. Um parser que exigisse objeto — como o que
   * existia aqui — descartaria justamente o texto da resposta.
   */
  it('entrega o `data` de `messages` como veio: a tupla mensagem + metadados', () => {
    const quadro =
      'event: messages\ndata: [{"type":"AIMessageChunk","content":"Oi","id":"ai-1"},{"langgraph_node":"agente"}]';
    expect(parseQuadro(quadro)).toEqual({
      event: 'messages',
      data: [{ type: 'AIMessageChunk', content: 'Oi', id: 'ai-1' }, { langgraph_node: 'agente' }],
    });
  });
});

describe('erroDoChat', () => {
  it('código desconhecido vira AI_UNKNOWN_ERROR e a mensagem do servidor não vem junto', () => {
    expect(
      erroDoChat({ code: 'AI_NOVIDADE', message: 'Falha em POST chat/completions. AI_BASE_URL.' }),
    ).toEqual({ code: 'AI_UNKNOWN_ERROR' });
  });

  it('mantém o resetsAt da cota', () => {
    expect(erroDoChat({ code: 'AI_QUOTA_EXCEEDED', resetsAt: '2026-08-07T00:00:00Z' })).toEqual({
      code: 'AI_QUOTA_EXCEEDED',
      resetsAt: '2026-08-07T00:00:00Z',
    });
  });
});

describe('streamChat', () => {
  const ocupada = () =>
    new Response(
      JSON.stringify({
        code: 'CHAT_RUN_IN_PROGRESS',
        message: 'Esta conversa ainda está respondendo.',
      }),
      { status: 409, headers: { 'content-type': 'application/json' } },
    );

  it('409 CHAT_RUN_IN_PROGRESS (a parada ainda fechando) tenta de novo com espera crescente', async () => {
    vi.useFakeTimers();
    try {
      configure();
      fetchMock
        .mockResolvedValueOnce(ocupada())
        .mockResolvedValueOnce(ocupada())
        .mockResolvedValueOnce(sse(['event: done\ndata: {"status":"completed"}\n\n']));
      const eventos = coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
      await vi.runAllTimersAsync();
      expect(await eventos).toEqual([{ event: 'done', data: { status: 'completed' } }]);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('se a conversa segue ocupada, desiste com o erro nomeado em vez de tentar para sempre', async () => {
    vi.useFakeTimers();
    try {
      configure();
      fetchMock.mockImplementation(async () => ocupada());
      const eventos = coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
      await vi.runAllTimersAsync();
      expect(await eventos).toEqual([
        { event: 'error', data: { code: 'CHAT_RUN_IN_PROGRESS' } },
        { event: 'done', data: { status: 'error' } },
      ]);
      expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
      expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(6);
      expect(textoDeErroDoChat({ code: 'CHAT_RUN_IN_PROGRESS' })).toMatch(/ainda/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('não corta o quadro que chega partido entre dois chunks', async () => {
    configure();
    fetchMock.mockResolvedValue(
      sse([
        'event: messages\ndata: [{"type":"AIMessageChunk","content":"Boa ',
        'tarde","id":"ai-1"},{}]\n\nevent: done\ndata: {"status":"completed"}\n\n',
      ]),
    );

    const eventos = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));

    expect(eventos).toEqual([
      {
        event: 'messages',
        data: [{ type: 'AIMessageChunk', content: 'Boa tarde', id: 'ai-1' }, {}],
      },
      { event: 'done', data: { status: 'completed' } },
    ]);
  });

  it('emite o último quadro mesmo sem linha em branco final', async () => {
    configure();
    fetchMock.mockResolvedValue(sse(['event: done\ndata: {"status":"completed"}']));

    expect(await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }))).toEqual([
      { event: 'done', data: { status: 'completed' } },
    ]);
  });

  it('manda a conversa e a mensagem, pelo proxy do Next, com Accept de event-stream', async () => {
    configure();
    fetchMock.mockResolvedValue(sse(['event: done\ndata: {"status":"completed"}\n\n']));

    await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/proxy/chat');
    expect(new Headers(init.headers).get('Accept')).toBe('text/event-stream');
    expect(JSON.parse(init.body as string)).toEqual({ conversationId: CONVERSA, message: 'oi' });
  });

  it('a retomada vai com o id da pausa e sem mensagem', async () => {
    configure();
    fetchMock.mockResolvedValue(sse(['event: done\ndata: {"status":"completed"}\n\n']));

    await coletar(
      streamChat({
        conversationId: CONVERSA,
        resume: { interruptId: 'p1', value: { approvals: { c1: true } } },
      }),
    );

    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)).toEqual({
      conversationId: CONVERSA,
      resume: { interruptId: 'p1', value: { approvals: { c1: true } } },
    });
  });

  it('falha de rede vira error + done — nunca exceção', async () => {
    configure();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }))).toEqual([
      { event: 'error', data: { code: 'AI_NETWORK_ERROR' } },
      { event: 'done', data: { status: 'error' } },
    ]);
  });

  it('queda no meio do stream preserva o que já chegou e termina com done', async () => {
    configure();
    const encoder = new TextEncoder();
    let puxadas = 0;
    // `pull`, e não `start`: um erro no `start` descarta o que já estava na fila,
    // e o caso aqui é o oposto — o primeiro pedaço chegou, a conexão caiu depois.
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        puxadas += 1;
        if (puxadas === 1)
          controller.enqueue(encoder.encode('event: start\ndata: {"runId":"r"}\n\n'));
        else controller.error(new Error('caiu'));
      },
    });
    fetchMock
      .mockResolvedValueOnce(new Response(body, { status: 200 }))
      // A reconexão acha o servidor sem a resposta (reiniciou): 204.
      .mockResolvedValue(new Response(null, { status: 204 }));

    expect(await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }))).toEqual([
      { event: 'start', data: { runId: 'r' } },
      { event: 'error', data: { code: 'AI_NETWORK_ERROR' } },
      { event: 'done', data: { status: 'error' } },
    ]);
  });

  it('queda no meio reconecta pelo live a partir do último id, sem repetir nada (ADR 035)', async () => {
    configure();
    const encoder = new TextEncoder();
    let puxadas = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        puxadas += 1;
        if (puxadas === 1)
          controller.enqueue(
            encoder.encode('id: 1\nevent: messages\ndata: [{"content":"Boa ","id":"ai-1"},{}]\n\n'),
          );
        else controller.error(new Error('caiu'));
      },
    });
    fetchMock
      .mockResolvedValueOnce(new Response(body, { status: 200 }))
      .mockResolvedValueOnce(
        sse([
          'id: 2\nevent: messages\ndata: [{"content":"tarde","id":"ai-1"},{}]\n\n',
          'id: 3\nevent: done\ndata: {"status":"completed"}\n\n',
        ]),
      );

    const eventos = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));

    expect(eventos.map((e) => e.id)).toEqual([1, 2, 3]);
    expect(eventos.at(-1)).toEqual({ event: 'done', data: { status: 'completed' }, id: 3 });
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(`/api/proxy/chat/conversations/${CONVERSA}/live?after=1`);
    expect(init.method).toBe('GET');
  });

  it('cota estourada chega como erro nomeado, com o horário em que volta', async () => {
    configure();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'AI_QUOTA_EXCEEDED',
          resetsAt: '2026-08-07T00:00:00Z',
          message: 'x',
        }),
        { status: 429 },
      ),
    );

    const [erro] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
    expect(erro).toEqual({
      event: 'error',
      data: { code: 'AI_QUOTA_EXCEEDED', resetsAt: '2026-08-07T00:00:00Z' },
    });
  });

  it('retomada fora de hora é 409 com o código de lá', async () => {
    configure();
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ code: 'CHAT_RESUME_MISMATCH', message: 'x' }), { status: 409 }),
    );

    const [erro] = await coletar(
      streamChat({ conversationId: CONVERSA, resume: { interruptId: 'p', value: true } }),
    );
    expect(erro).toEqual({ event: 'error', data: { code: 'CHAT_RESUME_MISMATCH' } });
  });

  it('sem código nomeado, o status ainda separa cota de provedor fora', async () => {
    configure();
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 503 }));

    const [cota] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
    const [fora] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
    expect(cota.data).toEqual({ code: 'AI_QUOTA_EXCEEDED' });
    expect(fora.data).toEqual({ code: 'AI_PROVIDER_UNREACHABLE' });
  });

  it('401 avisa o transporte antes de emitir o erro', async () => {
    const onUnauthorized = vi.fn();
    configure({ onUnauthorized });
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));

    const [erro] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));

    expect(onUnauthorized).toHaveBeenCalledWith({
      path: '/api/chat',
      body: null,
      attempt: 1,
      authorization: null,
    });
    expect(erro.data).toEqual({ code: 'AI_UNAUTHORIZED' });
  });

  // #557: o AI_UNAUTHORIZED do chat segue a regra do apiFetch: renova, refaz uma vez.
  it('401 com "retry" do transporte reabre a conversa uma vez, com o token novo', async () => {
    let token = 'velho';
    const onUnauthorized = vi.fn(async () => {
      token = 'novo';
      return 'retry' as const;
    });
    configure({ headers: () => ({ Authorization: `Bearer ${token}` }), onUnauthorized });
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(sse(['event: done\ndata: {"status":"completed"}\n\n']));

    const eventos = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));

    expect(eventos.map((e) => e.event)).not.toContain('error');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const segunda = fetchMock.mock.calls[1]![1] as RequestInit;
    expect(new Headers(segunda.headers).get('Authorization')).toBe('Bearer novo');
    expect(onUnauthorized).toHaveBeenCalledWith(
      expect.objectContaining({ attempt: 1, authorization: 'Bearer velho' }),
    );
  });

  it('401 de novo depois do "retry" avisa com attempt 2 e emite o erro, sem laço', async () => {
    const onUnauthorized = vi.fn(async (_ctx: { attempt: number }) => 'retry' as const);
    configure({ onUnauthorized });
    fetchMock.mockImplementation(async () => new Response('{}', { status: 401 }));

    const [erro] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUnauthorized.mock.calls.map(([ctx]) => (ctx as { attempt: number }).attempt)).toEqual([
      1, 2,
    ]);
    expect(erro.data).toEqual({ code: 'AI_UNAUTHORIZED' });
  });

  it('renovação sem rede (nos cabeçalhos ou no 401) vira erro de rede do chat, sem lançar', async () => {
    configure({
      headers: async () => {
        throw new TypeError('Network request failed');
      },
    });
    const [semToken] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
    expect(semToken.data).toEqual({ code: 'AI_NETWORK_ERROR' });
    expect(fetchMock).not.toHaveBeenCalled();

    configure({
      onUnauthorized: async () => {
        throw new TypeError('Network request failed');
      },
    });
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    const [no401] = await coletar(streamChat({ conversationId: CONVERSA, message: 'oi' }));
    expect(no401.data).toEqual({ code: 'AI_NETWORK_ERROR' });
  });
});

describe('textoDeErroDoChat', () => {
  it('separa os casos em que a ação de quem lê é diferente', () => {
    const cota = textoDeErroDoChat({ code: 'AI_QUOTA_EXCEEDED' });
    const fora = textoDeErroDoChat({ code: 'AI_PROVIDER_UNREACHABLE' });
    const config = textoDeErroDoChat({ code: 'AI_PROVIDER_NOT_CONFIGURED' });
    const sessao = textoDeErroDoChat({ code: 'MCP_UNAUTHORIZED' });
    expect(new Set([cota, fora, config, sessao]).size).toBe(4);
  });

  it('todo código conhecido tem cópia', () => {
    for (const code of CHAT_ERROR_CODES) {
      expect(textoDeErroDoChat({ code }).length).toBeGreaterThan(20);
    }
  });

  it('429 do provedor não vira cota — quem conversa não estourou limite nenhum', () => {
    expect(textoDeErroDoChat({ code: 'AI_PROVIDER_REFUSED' })).not.toContain('limite de uso');
  });

  it('a cota diz quando volta em data legível, e não em ISO', () => {
    const texto = textoDeErroDoChat({
      code: 'AI_QUOTA_EXCEEDED',
      resetsAt: '2026-08-07T00:00:00.000Z',
    });
    expect(texto).not.toContain('2026-08-07T00:00:00.000Z');
    expect(texto).toContain('2026');
    expect(texto).toMatch(/\d{2}\/\d{2}\/\d{4},? \d{2}:\d{2}/);
  });

  it('resetsAt impossível cai na frase sem horário em vez de derrubar o balão', () => {
    expect(textoDeErroDoChat({ code: 'AI_QUOTA_EXCEEDED', resetsAt: 'ontem' })).toContain(
      'volta amanhã',
    );
  });
});

describe('joinChatRun e stopChatRun (ADR 035)', () => {
  it('sem resposta rodando (204), termina sem emitir nada', async () => {
    configure();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    expect(await coletar(joinChatRun(CONVERSA))).toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `/api/proxy/chat/conversations/${CONVERSA}/live?after=0`,
    );
  });

  it('reenvia a partir do cursor pedido e segue até o done', async () => {
    configure();
    fetchMock.mockResolvedValue(sse(['id: 5\nevent: done\ndata: {"status":"completed"}\n\n']));

    expect(await coletar(joinChatRun(CONVERSA, { after: 4 }))).toEqual([
      { event: 'done', data: { status: 'completed' }, id: 5 },
    ]);
    expect(fetchMock.mock.calls[0][0]).toContain('/live?after=4');
  });

  it('parar é um POST no servidor', async () => {
    configure();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await stopChatRun(CONVERSA);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/proxy/chat/conversations/${CONVERSA}/stop`);
    expect(init.method).toBe('POST');
  });
});
