import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type {
  ChatAgents,
  ChatConversation,
  ChatMemory,
  ChatQuota,
  ChatStreamFrame,
  ChatTurnRequest,
  StreamChatInit,
} from '@fatia/api-client';

/**
 * A tela do chat com o runtime **de verdade** do assistant-ui (ADR 023).
 *
 * Só a rede é dublê: `streamChat` e as rotas de conversa. O resto — o
 * `useLangGraphRuntime`, a acumulação de fragmentos, a pausa, o `Command` de
 * retomada — é o código de produção. É o que prova que o protocolo que o agente
 * emite é o que o runtime entende, que é exatamente onde as três camadas da #247
 * divergiram antes.
 *
 * O streaming é dirigido à mão por `Fonte`: despejar todos os quadros e olhar o
 * fim passaria igual com uma tela que só renderiza quando o stream fecha.
 */

class Fonte {
  private quadros: ChatStreamFrame[] = [];
  private aguardando: (() => void) | null = null;
  private terminou = false;

  async *gerar(signal?: AbortSignal): AsyncGenerator<ChatStreamFrame> {
    let i = 0;
    for (;;) {
      if (signal?.aborted) return;
      if (i < this.quadros.length) {
        yield this.quadros[i];
        i += 1;
        continue;
      }
      if (this.terminou) return;
      await new Promise<void>((resolve) => {
        this.aguardando = resolve;
        signal?.addEventListener('abort', () => resolve(), { once: true });
      });
    }
  }

  emitir(...quadros: ChatStreamFrame[]): void {
    this.quadros.push(...quadros);
    this.aguardando?.();
    this.aguardando = null;
  }

  fechar(): void {
    this.terminou = true;
    this.aguardando?.();
    this.aguardando = null;
  }
}

const CONVERSA = '3f1c9a52-6b1e-4d8a-9c2f-0a5e7b3d1c44';

let fontes: Fonte[] = [];
const corpos: ChatTurnRequest[] = [];
let conversaGravada: ChatConversation | null = null;
const pushMock = vi.fn();
let liberarLista: () => void = () => {};
let listaLiberada: Promise<void> = Promise.resolve();
let cota: ChatQuota;
let memorias: ChatMemory[] = [];
let recursos = { photos: false, dictation: false };
let acesso: { allowed?: boolean; reason?: string } = {};
let agentes: ChatAgents = { defaultGroupId: null, agents: [] };
const aceito: { accepted: boolean; version: string; acceptedAt: string | null } = {
  accepted: true,
  version: '2026-11-16',
  acceptedAt: '2026-11-16T10:00:00.000Z',
};
const PROCESSADOR = {
  provider: 'OpenRouter',
  model: 'GLM 5.3 Flash, da Z.ai',
  searchEngine: 'Exa',
};
let aceites = { chat: aceito, webSearch: aceito, webSearchEnabled: true, processor: PROCESSADOR };
let aceiteFalha = false;
const acceptAiConsentMock = vi.fn(async (topico: 'chat' | 'web_search') => {
  aceites = { ...aceites, [topico === 'chat' ? 'chat' : 'webSearch']: aceito };
  return aceites;
});
const setWebSearchEnabledMock = vi.fn(async (ligada: boolean) => {
  aceites = { ...aceites, webSearchEnabled: ligada };
  return aceites;
});
const transcribeAudioMock = vi.fn(async (_audio: Blob) => ({ text: 'registra 200 g de frango' }));
const deleteChatMemoryMock = vi.fn(async (id: string) => {
  memorias = memorias.filter((m) => m.id !== id);
});

let fontesDoLive: Fonte[] = [];
const joinChatRunMock = vi.fn((_conversa: string, init?: StreamChatInit) => {
  const fonte = new Fonte();
  fontesDoLive.push(fonte);
  return fonte.gerar(init?.signal);
});
const stopChatRunMock = vi.fn(async (_conversa: string) => undefined);

const streamChatMock = vi.fn((corpo: ChatTurnRequest, init?: StreamChatInit) => {
  corpos.push(corpo);
  const fonte = new Fonte();
  fontes.push(fonte);
  return fonte.gerar(init?.signal);
});

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    streamChat: streamChatMock,
    joinChatRun: joinChatRunMock,
    stopChatRun: stopChatRunMock,
    listConversations: vi.fn(async () => {
      await listaLiberada;
      return [];
    }),
    getChatAvailability: vi.fn(async () => ({ available: true, ...recursos, ...acesso })),
    listChatAgents: vi.fn(async () => agentes),
    transcribeAudio: transcribeAudioMock,
    listChatToolTitles: vi.fn(async () => ({
      log_meal: 'Registrar refeição',
      list_meals: 'Listar refeições',
      get_today_summary: 'Resumo de hoje',
    })),
    getChatToolCatalog: vi.fn(async () => ({
      leave_group: {
        title: 'Sair de um grupo',
        kind: 'app_only',
        appOnly: { screen: 'Sobre a comunidade', path: '/community/:groupId/settings' },
      },
    })),
    getAiConsent: vi.fn(async () => {
      if (aceiteFalha) throw new actual.ApiError('fora do ar', 503);
      return aceites;
    }),
    acceptAiConsent: acceptAiConsentMock,
    setWebSearchEnabled: setWebSearchEnabledMock,
    previewChatAction: vi.fn(async () => ({
      valida: true,
      linhas: [{ rotulo: 'Item', valor: '200 g de Frango grelhado' }],
    })),
    getConversation: vi.fn(async () => {
      if (!conversaGravada) throw new actual.ApiError('Conversa não encontrada.', 404);
      return conversaGravada;
    }),
    sendChatFeedback: vi.fn(async () => undefined),
    getChatQuota: vi.fn(async () => cota),
    listChatMemories: vi.fn(async () => memorias),
    getAiSettings: vi.fn(async () => ({
      modes: { DAY_LOG: 'ASK', WORKOUT: 'ASK', GOALS: 'ASK', MEMORIES: 'ASK' },
      webSearchEnabled: aceites.webSearchEnabled,
      memories: { count: memorias.length, limit: 50 },
    })),
    deleteChatMemory: deleteChatMemoryMock,
  };
});

// O navegador de teste não tem canvas: a recodificação tem teste próprio, e aqui
// a foto já "sai" recodificada.
vi.mock('../foto', async () => {
  const actual = await vi.importActual<typeof import('../foto')>('../foto');
  return {
    ...actual,
    adaptadorDeFoto: {
      ...actual.adaptadorDeFoto,
      send: async (anexo: Parameters<typeof actual.adaptadorDeFoto.send>[0]) => ({
        ...anexo,
        status: { type: 'complete' as const },
        content: [{ type: 'image' as const, image: 'data:image/jpeg;base64,SEMEXIF' }],
      }),
    },
  };
});

vi.mock('next/navigation', () => ({
  usePathname: () => `/chat/${CONVERSA}`,
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

const { ChatRuntimeProvider } = await import('../chat-runtime-provider');
const { ChatScreen } = await import('../chat-screen');
const { AppTopBar, TopBarProvider } = await import('@/components/layout/app-top-bar');

beforeAll(() => {
  // `use-stick-to-bottom` e o `SwapLabel` dos elements medem com `ResizeObserver`,
  // que o jsdom não tem.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollTo = () => {};
  // A gaveta (`vaul`) consulta `matchMedia` e captura o ponteiro para o arrasto,
  // e o jsdom também não tem nenhum dos dois.
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  fontes = [];
  fontesDoLive = [];
  joinChatRunMock.mockClear();
  stopChatRunMock.mockClear();
  corpos.length = 0;
  conversaGravada = null;
  cota = {
    spentMicros: 0,
    limitMicros: null,
    usedRatio: null,
    resetsAt: '2026-09-26T00:00:00.000Z',
    allowed: true,
  };
  memorias = [];
  recursos = { photos: false, dictation: false };
  acesso = {};
  agentes = { defaultGroupId: null, agents: [] };
  deleteChatMemoryMock.mockClear();
  pushMock.mockClear();
  listaLiberada = Promise.resolve();
  transcribeAudioMock.mockClear();
  aceites = { chat: aceito, webSearch: aceito, webSearchEnabled: true, processor: PROCESSADOR };
  aceiteFalha = false;
  acceptAiConsentMock.mockClear();
  setWebSearchEnabledMock.mockClear();
});

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TopBarProvider>
        {/* O título e as gavetas moram na barra de topo do layout. */}
        <AppTopBar />
        <ChatRuntimeProvider>
          <ChatScreen />
        </ChatRuntimeProvider>
      </TopBarProvider>
    </QueryClientProvider>,
  );
}

async function enviar(texto: string) {
  const user = userEvent.setup();
  const campo = await screen.findByRole('textbox', { name: 'Mensagem para o Fatia' });
  await waitFor(() => expect(campo).toBeEnabled());
  await user.type(campo, texto);
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
  await waitFor(() => expect(fontes).toHaveLength(corpos.length || 1));
  return user;
}

const fragmento = (id: string, content: string): ChatStreamFrame => ({
  event: 'messages',
  data: [{ type: 'AIMessageChunk', content, id }, { langgraph_node: 'agente' }],
});

describe('ChatScreen', () => {
  it('manda a conversa da URL e a mensagem, e desenha a resposta token a token', async () => {
    montar();
    await enviar('bom dia');

    expect(corpos[0]).toEqual({ conversationId: CONVERSA, message: 'bom dia' });

    fontes[0].emitir(fragmento('ai-1', 'Bom '));
    expect(await screen.findByText('Bom')).toBeInTheDocument();
    expect(screen.queryByText('Bom dia!')).not.toBeInTheDocument();

    fontes[0].emitir(fragmento('ai-1', 'dia!'));
    expect(await screen.findByText('Bom dia!')).toBeInTheDocument();
  });

  it('citar um trecho da resposta: ele vai na frente da pergunta seguinte e aparece como citação', async () => {
    montar();
    const user = await enviar('quanto de proteína tem o frango?');
    fontes[0].emitir(fragmento('ai-1', 'Frango grelhado: 31 g de proteína por 100 g.'));
    fontes[0].emitir({ event: 'done', data: { status: 'completed' } });
    fontes[0].fechar();
    const resposta = await screen.findByText('Frango grelhado: 31 g de proteína por 100 g.');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeInTheDocument(),
    );

    // Seleciona um pedaço da resposta, como o mouse faria. O jsdom não mede
    // layout: a barra só precisa de um retângulo para se posicionar.
    const texto = resposta.firstChild!;
    const faixa = document.createRange();
    faixa.getBoundingClientRect = () => new DOMRect(0, 100, 50, 10);
    faixa.setStart(texto, 0);
    faixa.setEnd(texto, 'Frango grelhado: 31 g'.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(faixa);
    document.dispatchEvent(new MouseEvent('mouseup'));
    await user.click(await screen.findByRole('button', { name: 'Citar' }));

    expect(await screen.findByLabelText('Trecho citado')).toHaveTextContent(
      'Frango grelhado: 31 g',
    );
    await enviar('e o peixe?');

    expect(corpos[1]).toMatchObject({ message: '> Frango grelhado: 31 g\n\ne o peixe?' });
    expect(screen.queryByLabelText('Trecho citado')).not.toBeInTheDocument();
    const citacao = await screen.findByRole('blockquote');
    expect(citacao).toHaveTextContent('Frango grelhado: 31 g');
  });

  it('o campo espera a conversa abrir, em vez de perder o que foi digitado', async () => {
    // A chegada à conversa da URL zera o composer; o que se digitasse antes sumia.
    listaLiberada = new Promise((resolve) => {
      liberarLista = resolve;
    });
    recursos = { photos: true, dictation: true };
    montar();

    const campo = await screen.findByRole('textbox', { name: 'Mensagem para o Fatia' });
    expect(campo).toBeDisabled();
    expect(campo).toHaveAttribute('placeholder', 'Abrindo a conversa…');
    // A foto anexada nesse intervalo também sumiria na troca de conversa.
    expect(await screen.findByRole('button', { name: 'Anexar foto' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ditar mensagem' })).toBeDisabled();

    liberarLista();
    await waitFor(() => expect(campo).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Anexar foto' })).toBeEnabled();
  });

  it('o cabeçalho mostra o título que o servidor gerou depois do primeiro turno', async () => {
    montar();
    expect(await screen.findByRole('heading', { level: 1, name: 'Chat' })).toBeInTheDocument();
    await enviar('almocei arroz e feijão');

    conversaGravada = {
      id: CONVERSA,
      title: 'Almoço de arroz e feijão',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:01Z',
      messages: [],
    };
    fontes[0].emitir(fragmento('ai-1', 'Anotado.'), {
      event: 'done',
      data: { status: 'completed' },
    });
    fontes[0].fechar();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Almoço de arroz e feijão' }),
    ).toBeInTheDocument();
  });

  it('conversa nova, que ainda não existe no servidor, fica na URL dela ao enviar', async () => {
    // O 404 da conversa nova derrubava a troca de conversa do runtime, e o envio
    // levava a tela para `/chat/__LOCALID_…`, vazia.
    montar();
    await enviar('bom dia');
    fontes[0].emitir(fragmento('ai-1', 'Bom dia!'), {
      event: 'done',
      data: { status: 'completed' },
    });
    fontes[0].fechar();

    expect(await screen.findByText('Bom dia!')).toBeInTheDocument();
    for (const [destino] of pushMock.mock.calls) {
      expect(destino).toMatch(/^\/chat\/[0-9a-f-]{36}$/);
    }
  });

  it('mostra "Pensando" até o primeiro token', async () => {
    montar();
    await enviar('bom dia');

    expect(await screen.findByLabelText('Pensando')).toBeInTheDocument();
    fontes[0].emitir(fragmento('ai-1', 'Oi'));
    await screen.findByText('Oi');
    expect(screen.queryByLabelText('Pensando')).not.toBeInTheDocument();
  });

  it('o raciocínio do modelo não aparece: só o "Pensando" e depois a resposta (#487)', async () => {
    montar();
    await enviar('quanto comi hoje?');
    const pensou = { type: 'reasoning', reasoning: 'Preciso somar os itens.', index: 0 };

    fontes[0].emitir({
      event: 'messages',
      data: [
        { type: 'AIMessageChunk', content: [pensou], id: 'ai-1' },
        { langgraph_node: 'agente' },
      ],
    });
    // O rascunho não é resposta: enquanto só ele chega, a tela segue dizendo que pensa.
    await waitFor(() => expect(screen.getByLabelText('Pensando')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Pensando…|Como pensei/ })).not.toBeInTheDocument();

    fontes[0].emitir(fragmento('ai-1', 'Você comeu 640 kcal.'), {
      event: 'messages/complete',
      data: [
        {
          type: 'ai',
          id: 'ai-1',
          content: [pensou, { type: 'text', text: 'Você comeu 640 kcal.' }],
        },
      ],
    });
    fontes[0].fechar();

    expect(await screen.findByText('Você comeu 640 kcal.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Como pensei/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Preciso somar os itens.')).not.toBeInTheDocument();
  });

  it('rotula a tool pelo título que o agente anunciou', async () => {
    montar();
    await enviar('o que comi?');

    fontes[0].emitir(
      { event: 'catalog', data: { tools: { list_meals: 'Listar refeições' } } },
      {
        event: 'updates',
        data: {
          agente: {
            messages: [
              {
                type: 'ai',
                id: 'ai-1',
                content: '',
                tool_calls: [{ id: 'c1', name: 'list_meals', args: { date: '2026-08-05' } }],
              },
            ],
          },
        },
      },
    );

    expect((await screen.findAllByText(/Listar refeições/)).length).toBeGreaterThan(0);
    // Quem conversa não lê o nome técnico da tool nem o JSON dos argumentos.
    const conversa = screen.getByRole('log');
    expect(conversa.textContent).not.toMatch(/list_meals|2026-08-05|\{/);
  });

  it('depois do F5, a tool do histórico aparece pelo título, e não pelo nome técnico', async () => {
    conversaGravada = {
      id: CONVERSA,
      title: 'Almoço',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'almocei frango',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '2026-09-25T12:00:00Z',
        },
        {
          id: 'm2',
          role: 'assistant',
          content: 'Registrei.',
          tools: [{ name: 'log_meal' }],
          metadata: { status: 'completed' },
          runId: 'r',
          review: null,
          createdAt: '2026-09-25T12:00:01Z',
        },
      ],
    };
    montar();

    expect((await screen.findAllByText('Registrar refeição')).length).toBeGreaterThan(0);
    expect(screen.getByRole('log').textContent).not.toMatch(/log_meal|Log meal/);
  });

  it('a escrita pausa num cartão, e confirmar retoma com o id da pausa', async () => {
    montar();
    const user = await enviar('almocei 200 g de frango');

    fontes[0].emitir(
      {
        event: 'updates',
        data: {
          agente: {
            messages: [
              {
                type: 'ai',
                id: 'ai-1',
                content: 'Vou registrar.',
                tool_calls: [{ id: 'c1', name: 'log_meal', args: { grams: 200 } }],
              },
            ],
          },
        },
      },
      {
        event: 'updates',
        data: {
          __interrupt__: [
            {
              id: 'pausa-1',
              value: {
                kind: 'confirm',
                prompt: 'Registrar refeição',
                actions: [
                  {
                    kind: 'confirm',
                    toolCallId: 'c1',
                    tool: 'log_meal',
                    title: 'Registrar refeição',
                    prompt: 'Registrar refeição',
                    arguments: { grams: 200 },
                  },
                ],
              },
            },
          ],
        },
      },
      { event: 'done', data: { status: 'interrupted' } },
    );
    fontes[0].fechar();

    const cartao = await screen.findByRole('group', { name: 'Ação aguardando confirmação' });
    expect(within(cartao).getByText('Confere antes de gravar')).toBeInTheDocument();
    expect(await within(cartao).findByText('200 g de Frango grelhado')).toBeInTheDocument();
    expect(cartao.textContent).not.toContain('log_meal');

    await user.click(within(cartao).getByRole('button', { name: 'Gravar' }));

    await waitFor(() => expect(corpos).toHaveLength(2));
    expect(corpos[1]).toEqual({
      conversationId: CONVERSA,
      resume: { interruptId: 'pausa-1', value: { approvals: { c1: true }, answers: {} } },
    });
  });

  it('erro no meio da resposta vira aviso com o texto do código, e não a prosa do servidor', async () => {
    montar();
    await enviar('oi');

    fontes[0].emitir(
      fragmento('ai-1', 'Consultando'),
      { event: 'error', data: { code: 'MCP_UNAUTHORIZED', message: 'Bearer recusado em /mcp' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();

    expect(await screen.findByText(/Sua sessão expirou/)).toBeInTheDocument();
    expect(screen.queryByText(/Bearer recusado/)).not.toBeInTheDocument();
  });

  it('no Free, o chat mostra o Al-M1 (#386) e os caminhos, sem caixa de mensagem', async () => {
    acesso = { allowed: false, reason: 'plan_required' };
    montar();

    expect(await screen.findByRole('heading', { name: 'Fotografe o prato' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver o PRO' })).toHaveAttribute(
      'href',
      '/plan?recurso=chat',
    );
    expect(screen.getByRole('link', { name: /usar minha ia pelo mcp/i })).toHaveAttribute(
      'href',
      '/profile/connect',
    );
    expect(
      screen.queryByRole('textbox', { name: 'Mensagem para o Fatia' }),
    ).not.toBeInTheDocument();
  });

  it('o plano que acaba no meio da conversa leva ao plano, sem "tentar de novo"', async () => {
    montar();
    await enviar('oi');
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_PLAN_REQUIRED', message: 'plano' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();

    expect(await screen.findByText(/faz parte do plano PRO/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver o plano PRO' })).toHaveAttribute(
      'href',
      '/plan?recurso=chat',
    );
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });

  it('erro antes da primeira palavra aparece no turno de agora, e não na resposta anterior', async () => {
    montar();
    await enviar('oi');
    fontes[0].emitir(fragmento('ai-1', 'Olá!'), { event: 'done', data: { status: 'completed' } });
    fontes[0].fechar();
    expect(await screen.findByText('Olá!')).toBeInTheDocument();

    await enviar('quanto comi hoje?');
    fontes[1].emitir(
      { event: 'error', data: { code: 'AI_RESPONSE_UNPARSEABLE', message: 'cota' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[1].fechar();

    // Um aviso só, e DEPOIS da pergunta que falhou. Sem a separação, o runtime
    // marcava como falha a última resposta que conhecia — a "Olá!", que estava
    // certa — e o cartão aparecia acima da pergunta de agora.
    const avisos = await screen.findAllByText('A resposta falhou');
    expect(avisos).toHaveLength(1);
    const pergunta = screen.getByText('quanto comi hoje?');
    expect(
      pergunta.compareDocumentPosition(avisos[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('não mostra quanto a resposta demorou: medida de desenvolvimento, não de quem conversa (#487)', async () => {
    montar();
    await enviar('oi');
    fontes[0].emitir(
      fragmento('ai-1', 'Olá!'),
      { event: 'done', data: { status: 'completed', durationMs: 4180, ttftMs: 950 } },
      { event: 'persisted', data: { messageId: 'ai-1', assistantMessageId: 'linha-1' } },
    );
    fontes[0].fechar();

    expect(await screen.findByText('Olá!')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copiar resposta' })).toBeInTheDocument(),
    );
    expect(screen.queryByText('4,2 s')).not.toBeInTheDocument();
    expect(screen.queryByText('950 ms')).not.toBeInTheDocument();
    expect(screen.queryByText(/respondeu em|começou em/)).not.toBeInTheDocument();
  });

  it('depois do F5, confirmação e retomada viram uma resposta, com o estado da última parte', async () => {
    const linha = (id: string, extra: Partial<ChatConversation['messages'][number]>) => ({
      id,
      role: 'assistant' as const,
      content: '',
      tools: null,
      metadata: null,
      runId: null,
      review: null,
      createdAt: '2026-09-25T12:00:01Z',
      ...extra,
    });
    conversaGravada = {
      id: CONVERSA,
      title: 'Almoço',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      messages: [
        linha('m1', { role: 'user', content: 'registra o almoço' }),
        linha('m2', {
          tools: [{ name: 'log_meal' }],
          metadata: { status: 'resolved', durationMs: 1100 },
        }),
        linha('m3', { content: 'Registrado.', metadata: { status: 'stopped', durationMs: 7700 } }),
      ],
    };
    montar();

    expect(await screen.findByText('Resposta interrompida')).toBeInTheDocument();
    // O tempo do pedido de confirmação não pode passar pelo da resposta.
    expect(screen.queryByText('1,1 s')).not.toBeInTheDocument();
  });

  it('parar um turno antes de ele começar não traz de volta o erro do turno anterior', async () => {
    montar();
    await enviar('oi');
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_RESPONSE_UNPARSEABLE', message: 'cota' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();
    expect(await screen.findByText('A resposta falhou')).toBeInTheDocument();

    const user = await enviar('e agora?');
    await user.click(await screen.findByRole('button', { name: 'Parar resposta' }));

    await waitFor(() => expect(screen.queryByText('A resposta falhou')).not.toBeInTheDocument());
  });

  it('parar a resposta deixa a etiqueta de interrompida, e não um fim normal', async () => {
    montar();
    const user = await enviar('me conta do meu almoço');
    fontes[0].emitir(fragmento('ai-1', 'Seu almoço teve 42 g de'));
    expect(await screen.findByText('Seu almoço teve 42 g de')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Parar resposta' }));

    expect(await screen.findByText('Resposta interrompida')).toBeInTheDocument();
  });

  it('parar antes do primeiro token também deixa a etiqueta de interrompida', async () => {
    montar();
    const user = await enviar('me conta do meu almoço');
    await user.click(await screen.findByRole('button', { name: 'Parar resposta' }));

    expect(await screen.findByText('Resposta interrompida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
  });

  async function enfileirar(user: ReturnType<typeof userEvent.setup>, texto: string) {
    await user.type(screen.getByRole('textbox', { name: 'Mensagem para o Fatia' }), texto);
    await user.click(screen.getByRole('button', { name: 'Enviar depois desta resposta' }));
  }

  it('resposta que falha para a fila: nada sai sozinho, e cada item tem Enviar e Descartar', async () => {
    montar();
    const user = await enviar('quanto comi hoje?');
    await enfileirar(user, 'e o jantar?');
    await enfileirar(user, 'e amanhã?');
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_PROVIDER_ERROR', message: 'x' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();

    expect(await screen.findByText(/A resposta anterior falhou/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(fontes).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Descartar: e amanhã?' }));
    await user.click(screen.getByRole('button', { name: 'Enviar: e o jantar?' }));
    await waitFor(() => expect(fontes).toHaveLength(2));
    expect(corpos[1]).toMatchObject({ message: 'e o jantar?' });
  });

  it('"Tentar de novo" reenvia a pergunta que falhou, e não a última da conversa', async () => {
    montar();
    await enviar('quanto comi hoje?');
    fontes[0].emitir(
      fragmento('ai-1', 'Você'),
      { event: 'error', data: { code: 'AI_PROVIDER_ERROR', message: 'x' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();
    expect(await screen.findByText('A IA está fora do ar')).toBeInTheDocument();
    const user = await enviar('e de proteína?');
    fontes[1].emitir(fragmento('ai-2', 'Bastante.'), {
      event: 'done',
      data: { status: 'completed' },
    });
    fontes[1].fechar();
    expect(await screen.findByText('Bastante.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(fontes).toHaveLength(3));
    expect(corpos[2]).toMatchObject({ message: 'quanto comi hoje?' });
  });

  it('"Tentar de novo" depois de responder a uma pausa recarrega a conversa, e não reenvia a pergunta (#545)', async () => {
    // Reenviar a pergunta abandonava o cartão que o servidor já tinha aberto
    // na volta que falhou: a pessoa via a mesma frase de novo e o cartão sumia.
    montar();
    const user = await enviar('comi uma fatia de bolo');
    fontes[0].emitir(
      {
        event: 'updates',
        data: {
          __interrupt__: [
            {
              id: 'pausa-1',
              value: {
                kind: 'continue',
                prompt: 'Já consultei 4 coisas. Continuo?',
                actions: [],
                count: 4,
              },
            },
          ],
        },
      },
      { event: 'done', data: { status: 'interrupted' } },
    );
    fontes[0].fechar();
    const pausa = await screen.findByRole('group', { name: 'Já consultei 4 coisas. Continuo?' });
    await user.click(within(pausa).getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(fontes).toHaveLength(2));
    expect(corpos[1]).toMatchObject({ resume: { interruptId: 'pausa-1' } });

    // A volta seguinte abriu o cartão de gravar no servidor, mas a conexão caiu.
    conversaGravada = {
      id: CONVERSA,
      title: 'Lanche',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'comi uma fatia de bolo',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '2026-09-25T12:00:00Z',
        },
        {
          id: 'm2',
          role: 'assistant',
          content: '',
          tools: [{ name: 'log_meal' }],
          metadata: {
            status: 'interrupted',
            interrupt: {
              id: 'pausa-2',
              value: {
                kind: 'confirm',
                prompt: 'Registrar refeição',
                actions: [
                  {
                    kind: 'confirm',
                    toolCallId: 'w1',
                    tool: 'log_meal',
                    title: 'Registrar refeição',
                    prompt: 'Registrar refeição',
                    arguments: { grams: 80 },
                  },
                ],
              },
            },
          },
          runId: 'r',
          review: null,
          createdAt: '2026-09-25T12:00:01Z',
        },
      ],
    };
    fontes[1].emitir(
      { event: 'error', data: { code: 'AI_PROVIDER_ERROR', message: 'x' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[1].fechar();
    expect(await screen.findByText('A IA está fora do ar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    const cartao = await screen.findByRole('group', { name: 'Ação aguardando confirmação' });
    expect(within(cartao).getByRole('button', { name: 'Gravar' })).toBeInTheDocument();
    expect(fontes).toHaveLength(2);
    expect(corpos.filter((c) => 'message' in c)).toHaveLength(1);
    expect(screen.queryByText('A IA está fora do ar')).not.toBeInTheDocument();
  });

  it('depois de parar, a fila espera o servidor fechar o turno', async () => {
    let liberar!: () => void;
    stopChatRunMock.mockImplementationOnce(
      () => new Promise<undefined>((resolve) => (liberar = () => resolve(undefined))),
    );
    montar();
    const user = await enviar('me conta do meu almoço');
    fontes[0].emitir(fragmento('ai-1', 'Seu almoço teve'));
    expect(await screen.findByText('Seu almoço teve')).toBeInTheDocument();
    await enfileirar(user, 'e o jantar?');

    await user.click(screen.getByRole('button', { name: 'Parar resposta' }));
    await waitFor(() => expect(stopChatRunMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(fontes).toHaveLength(1);

    liberar();
    await waitFor(() => expect(fontes).toHaveLength(2));
    expect(corpos[1]).toMatchObject({ message: 'e o jantar?' });
  });

  it('parar vai ao servidor, e não só fecha a conexão (ADR 035)', async () => {
    montar();
    const user = await enviar('me conta do meu almoço');
    fontes[0].emitir(fragmento('ai-1', 'Seu almoço teve'));
    expect(await screen.findByText('Seu almoço teve')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Parar resposta' }));

    await waitFor(() => expect(stopChatRunMock).toHaveBeenCalledWith(CONVERSA));
  });

  it('conversa que ainda responde no servidor: ao abrir, acompanha a resposta ao vivo (ADR 035)', async () => {
    conversaGravada = {
      id: CONVERSA,
      title: 'Almoço',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      running: true,
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'quanto de proteína hoje?',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '2026-09-25T12:00:00Z',
        },
      ],
    };
    montar();

    expect(await screen.findByText('quanto de proteína hoje?')).toBeInTheDocument();
    await waitFor(() => expect(joinChatRunMock).toHaveBeenCalledWith(CONVERSA, expect.anything()));
    // Nenhum turno novo: é a mesma resposta, vista de novo.
    expect(streamChatMock).not.toHaveBeenCalled();

    fontesDoLive[0].emitir(fragmento('ai-1', 'Você comeu 92 g.'));
    expect(await screen.findByText('Você comeu 92 g.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parar resposta' })).toBeInTheDocument();

    fontesDoLive[0].emitir({ event: 'done', data: { status: 'completed' } });
    fontesDoLive[0].fechar();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Parar resposta' })).not.toBeInTheDocument(),
    );
  });

  it('depois do F5, a resposta parada volta, sem o tempo gravado', async () => {
    const linha = (id: string, extra: Partial<ChatConversation['messages'][number]>) => ({
      id,
      role: 'assistant' as const,
      content: '',
      tools: null,
      metadata: null,
      runId: null,
      review: null,
      createdAt: '2026-09-25T12:00:01Z',
      ...extra,
    });
    conversaGravada = {
      id: CONVERSA,
      title: 'Almoço',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      messages: [
        linha('m1', { role: 'user', content: 'oi' }),
        linha('m2', {
          content: 'Olá!',
          metadata: { status: 'completed', durationMs: 2300, ttftMs: 400 },
        }),
        linha('m3', { role: 'user', content: 'me conta do almoço' }),
        linha('m4', { content: 'Seu almoço teve', metadata: { status: 'stopped' } }),
      ],
    };
    montar();

    expect(await screen.findByText('Resposta interrompida')).toBeInTheDocument();
    expect(screen.queryByText('2,3 s')).not.toBeInTheDocument();
  });

  it('F5 com pausa pendente traz o cartão de volta', async () => {
    conversaGravada = {
      id: CONVERSA,
      title: 'Almoço',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'almocei',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '2026-09-25T12:00:00Z',
        },
        {
          id: 'm2',
          role: 'assistant',
          content: '',
          tools: [{ name: 'log_meal' }],
          metadata: {
            status: 'interrupted',
            interrupt: {
              id: 'pausa-9',
              value: {
                kind: 'question',
                prompt: 'Quantas gramas?',
                actions: [
                  {
                    kind: 'question',
                    toolCallId: 'q1',
                    messageId: 'tool-q1',
                    prompt: 'Quantas gramas?',
                    fields: [],
                  },
                ],
              },
            },
          },
          runId: 'r',
          review: null,
          createdAt: '2026-09-25T12:00:01Z',
        },
      ],
    };
    montar();

    expect(await screen.findByText('almocei')).toBeInTheDocument();
    expect(
      await screen.findByRole('group', { name: 'Pergunta do assistente' }),
    ).toBeInTheDocument();
  });

  describe('depois do F5, as tools voltam como aconteceram', () => {
    const linha = (id: string, extra: Partial<ChatConversation['messages'][number]>) => ({
      id,
      role: 'assistant' as const,
      content: '',
      tools: null,
      metadata: null,
      runId: null,
      review: null,
      createdAt: '2026-09-25T12:00:01Z',
      ...extra,
    });
    const conversa = (messages: ChatConversation['messages']): ChatConversation => ({
      id: CONVERSA,
      title: 'Hoje',
      createdAt: '2026-09-25T12:00:00Z',
      updatedAt: '2026-09-25T12:00:00Z',
      messages,
    });

    it('o cartão da tool volta, recolhido na linha; tocar abre (#487)', async () => {
      conversaGravada = conversa([
        linha('m1', { role: 'user', content: 'quanto comi hoje?' }),
        linha('m2', {
          content: 'Hoje você comeu 1.832 kcal.',
          tools: [{ name: 'get_today_summary' }],
          metadata: {
            status: 'completed',
            toolCalls: [{ id: 'c1', name: 'get_today_summary' }],
            toolResults: [{ id: 'c1', status: 'success' }],
            artifacts: {
              c1: {
                toolCallId: 'c1',
                kind: 'metric',
                label: 'Calorias de hoje',
                value: 1832,
                unit: 'kcal',
              },
            },
          },
        }),
      ]);
      montar();

      const linhaDaTool = await screen.findByRole('button', { name: /Resumo de hoje/ });
      expect(linhaDaTool).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('figure', { name: 'Calorias de hoje' })).not.toBeInTheDocument();
      await userEvent.setup().click(linhaDaTool);
      const cartao = await screen.findByRole('figure', { name: 'Calorias de hoje' });
      expect(within(cartao).getByText('1.832')).toBeInTheDocument();
    });

    it('a escrita recusada volta como recusada, e não como feita', async () => {
      // A chamada está na linha do pedido; o desfecho, na da retomada.
      conversaGravada = conversa([
        linha('m1', { role: 'user', content: 'registra o almoço' }),
        linha('m2', {
          tools: [{ name: 'log_meal' }],
          metadata: { status: 'resolved', toolCalls: [{ id: 'c1', name: 'log_meal' }] },
        }),
        linha('m3', {
          content: 'Tudo bem, não registrei.',
          metadata: {
            status: 'completed',
            toolResults: [
              {
                id: 'c1',
                status: 'error',
                errorText: 'A pessoa recusou esta alteração na tela. Nada foi gravado.',
              },
            ],
          },
        }),
      ]);
      montar();

      // `findAll`: o rótulo tem duas camadas (a da troca animada), como todo passo.
      expect(await screen.findAllByText('Registrar refeição · você pediu ajuste')).not.toHaveLength(
        0,
      );
      expect(screen.queryByLabelText('Feito')).not.toBeInTheDocument();
    });

    it('a tool que falhou diz que não deu certo, com o motivo atrás de um toque', async () => {
      conversaGravada = conversa([
        linha('m1', { role: 'user', content: 'o que comi?' }),
        linha('m2', {
          content: 'Não consegui ver agora.',
          tools: [{ name: 'list_meals' }],
          metadata: {
            status: 'completed',
            toolCalls: [{ id: 'c1', name: 'list_meals' }],
            toolResults: [{ id: 'c1', status: 'error', errorText: 'Serviço fora do ar.' }],
          },
        }),
      ]);
      montar();
      const user = userEvent.setup();

      expect(await screen.findAllByText('Listar refeições · não deu certo')).not.toHaveLength(0);
      expect(screen.queryByText('Serviço fora do ar.')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Ver detalhe' }));
      expect(screen.getByText('Serviço fora do ar.')).toBeInTheDocument();
    });
  });

  it('três tools seguidas viram um cabeçalho; com uma falha, ficam à mostra', async () => {
    const chamadas = (mensagem: string, ids: string[]) => ({
      event: 'updates',
      data: {
        agente: {
          messages: [
            {
              type: 'ai',
              id: mensagem,
              content: '',
              tool_calls: ids.map((id) => ({ id, name: 'list_meals', args: {} })),
            },
          ],
        },
      },
    });
    const resultado = (id: string, status: 'success' | 'error') => ({
      event: 'updates',
      data: {
        ferramentas: {
          messages: [
            {
              type: 'tool',
              id: `t-${id}`,
              tool_call_id: id,
              name: 'list_meals',
              content: 'x',
              status,
            },
          ],
        },
      },
    });

    montar();
    await enviar('o que comi essa semana?');
    fontes[0].emitir(
      chamadas('ai-1', ['c1', 'c2', 'c3']),
      resultado('c1', 'success'),
      resultado('c2', 'success'),
      resultado('c3', 'success'),
      fragmento('ai-2', 'Pronto.'),
      { event: 'done', data: { status: 'completed' } },
    );
    fontes[0].fechar();
    expect(await screen.findByRole('button', { name: 'Consultei 3 coisas' })).toBeInTheDocument();

    await enviar('e na anterior?');
    fontes[1].emitir(
      chamadas('ai-10', ['d1', 'd2', 'd3']),
      resultado('d1', 'success'),
      resultado('d2', 'error'),
      resultado('d3', 'success'),
      fragmento('ai-3', 'Uma parte falhou.'),
      { event: 'done', data: { status: 'completed' } },
    );
    fontes[1].fechar();
    expect(await screen.findByText('Uma parte falhou.')).toBeInTheDocument();
    // Só o primeiro turno agrupou: a falha não fica atrás de "Consultei 3 coisas".
    expect(screen.getAllByRole('button', { name: /Consultei/ })).toHaveLength(1);
    expect(screen.getAllByText('Listar refeições · não deu certo')).not.toHaveLength(0);
  });

  it('o artefato da tool fica recolhido na linha e abre no cartão dela, com o número inteiro', async () => {
    montar();
    const user = await enviar('quanto comi hoje?');

    fontes[0].emitir(
      {
        event: 'updates',
        data: {
          agente: {
            messages: [
              {
                type: 'ai',
                id: 'ai-1',
                content: '',
                tool_calls: [{ id: 'c1', name: 'get_today_summary', args: {} }],
              },
            ],
          },
        },
      },
      {
        event: 'updates',
        data: {
          ferramentas: {
            messages: [
              {
                type: 'tool',
                id: 'tool-c1',
                tool_call_id: 'c1',
                name: 'get_today_summary',
                content: '{"nutrition":{}}',
              },
            ],
          },
        },
      },
      {
        event: 'artifact',
        data: {
          toolCallId: 'c1',
          kind: 'metric',
          label: 'Calorias de hoje',
          value: 1832,
          unit: 'kcal',
          target: { min: 1800, max: 2200 },
        },
      },
    );

    // Consulta é detalhe (#487): a linha diz o resultado, e o cartão abre a quem tocar.
    const linhaDaTool = await screen.findByRole('button', { name: /Resumo de hoje/ });
    expect(screen.queryByRole('figure', { name: 'Calorias de hoje' })).not.toBeInTheDocument();
    await user.click(linhaDaTool);
    const cartao = await screen.findByRole('figure', { name: 'Calorias de hoje' });
    expect(within(cartao).getByText('1.832')).toBeInTheDocument();
    expect(within(cartao).getByText('meta 1.800–2.200')).toBeInTheDocument();
  });

  it('o plano de passos do turno não aparece (#487)', async () => {
    montar();
    await enviar('compara minha semana com a anterior');

    fontes[0].emitir(
      {
        event: 'plan',
        data: {
          steps: [
            { id: '1', title: 'Ler esta semana', status: 'done' },
            { id: '2', title: 'Ler a semana anterior', status: 'running' },
          ],
        },
      },
      fragmento('ai-1', 'Comparando.'),
    );

    expect(await screen.findByText('Comparando.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Plano' })).not.toBeInTheDocument();
    expect(screen.queryByText('Ler esta semana')).not.toBeInTheDocument();
  });

  it('avisa quando a cota de IA do dia acabou', async () => {
    cota = { ...cota, limitMicros: 100_000, spentMicros: 100_000, usedRatio: 1, allowed: false };
    montar();

    // Prancha Al-M11, "Cota": o cartão no lugar do aviso, com o registro manual a um toque.
    const cartao = await screen.findByRole('status');
    expect(cartao).toHaveTextContent('Limite de hoje atingido');
    expect(cartao).toHaveTextContent('O registro manual segue normal.');
    expect(within(cartao).getByRole('link', { name: 'Registrar à mão' })).toHaveAttribute(
      'href',
      '/nutrition',
    );
    expect(screen.getByRole('textbox', { name: 'Mensagem para o Fatia' })).toHaveAttribute(
      'placeholder',
      'Volta amanhã',
    );
  });

  it('a cota que acaba no meio da conversa vira o cartão da Al-M11, sem "tentar de novo"', async () => {
    montar();
    await enviar('oi');
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_QUOTA_EXCEEDED', message: 'cota' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();

    expect(await screen.findByText('Limite de hoje atingido')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Registrar à mão' })[0]).toHaveAttribute(
      'href',
      '/nutrition',
    );
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });

  it('IA fora do ar: a mensagem ficou salva, e "Tentar de novo" reenvia', async () => {
    montar();
    await enviar('oi');
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_PROVIDER_UNREACHABLE', message: 'fora' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();

    expect(await screen.findByText('A IA está fora do ar')).toBeInTheDocument();
    expect(
      screen.getByText('Sua mensagem ficou salva. O resto do app funciona normalmente.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('enquanto pensa, só o "Pensando", sem cartão nem texto a mais (#487)', async () => {
    montar();
    await enviar('oi');

    expect(await screen.findByLabelText('Pensando')).toBeInTheDocument();
    expect(screen.queryByText(/Pode sair da tela/)).not.toBeInTheDocument();
  });

  it('a resposta parada oferece "Continuar"', async () => {
    montar();
    const user = await enviar('me conta do meu almoço');
    fontes[0].emitir(fragmento('ai-1', 'Seu almoço teve 42 g de'));
    expect(await screen.findByText('Seu almoço teve 42 g de')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Parar resposta' }));

    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeInTheDocument();
  });

  it('a gaveta de memórias lista e esquece com dois toques', async () => {
    memorias = [
      {
        id: 'm-1',
        content: 'Não come carne nem ovo.',
        category: null,
        createdAt: '2026-09-25T12:00:00Z',
      },
    ];
    const user = userEvent.setup();
    montar();

    // O topo tem só o essencial (#487): as memórias ficam na config da IA, dentro das conversas.
    expect(screen.queryByRole('button', { name: 'O que a IA lembra' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Conversas' }));
    await user.click(await screen.findByRole('button', { name: 'Configurações da IA' }));
    await user.click(await screen.findByRole('button', { name: /O que a IA lembra/ }));
    expect(await screen.findByText('Não come carne nem ovo.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Esquecer: Não come carne nem ovo.' }));
    expect(deleteChatMemoryMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirmar: esquecer' }));

    await waitFor(() => expect(deleteChatMemoryMock).toHaveBeenCalledWith('m-1'));
    expect(await screen.findByText('Nada guardado')).toBeInTheDocument();
  });

  it('sem visão nem ditado na instância, o composer não mostra câmera nem microfone', async () => {
    montar();

    await screen.findByRole('textbox', { name: 'Mensagem para o Fatia' });
    expect(screen.queryByRole('button', { name: 'Anexar foto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ditar mensagem' })).not.toBeInTheDocument();
  });

  it('a foto vai no corpo do turno, recodificada, e só a foto já basta para enviar', async () => {
    recursos = { photos: true, dictation: false };
    const user = userEvent.setup();
    montar();

    await screen.findByRole('button', { name: 'Anexar foto' });
    const arquivo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'prato.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(screen.getByTestId('entrada-de-foto'), arquivo);
    expect(await screen.findByRole('button', { name: 'Tirar foto' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
    await waitFor(() => expect(corpos).toHaveLength(1));

    expect(corpos[0]).toEqual({
      conversationId: CONVERSA,
      message: 'O que tem nesta foto?',
      photos: [{ mediaType: 'image/jpeg', data: 'SEMEXIF' }],
    });
  });

  it('o ditado preenche o campo e não envia nada', async () => {
    recursos = { photos: false, dictation: true };
    const pararTrilha = vi.fn();
    const gravadores: {
      onstop: (() => void) | null;
      ondataavailable: ((e: { data: Blob }) => void) | null;
    }[] = [];
    class GravadorFalso {
      static isTypeSupported = (tipo: string) => tipo === 'audio/webm;codecs=opus';
      mimeType = 'audio/webm;codecs=opus';
      onstop: (() => void) | null = null;
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      constructor() {
        gravadores.push(this);
      }
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(['audio'], { type: this.mimeType }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', GravadorFalso);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: pararTrilha }] })) },
    });
    const user = userEvent.setup();
    montar();

    await user.click(await screen.findByRole('button', { name: 'Ditar mensagem' }));
    // Gravando (Al-M17, #544): a barra toma o lugar do campo, com Cancelar e Parar.
    expect(await screen.findByTestId('dictation-recording')).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Mensagem para o Fatia' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar o ditado' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Parar e transcrever' }));

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Mensagem para o Fatia' })).toHaveValue(
        'registra 200 g de frango',
      ),
    );
    expect(transcribeAudioMock.mock.calls[0][0].type).toBe('audio/webm;codecs=opus');
    expect(pararTrilha).toHaveBeenCalled();
    expect(corpos).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});

describe('ChatScreen — o ditado com estados (#544)', () => {
  class GravadorFalso {
    static isTypeSupported = () => true;
    mimeType = 'audio/webm';
    onstop: (() => void) | null = null;
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    start() {}
    stop() {
      this.ondataavailable?.({ data: new Blob(['a'], { type: this.mimeType }) });
      this.onstop?.();
    }
  }

  beforeEach(() => {
    vi.stubGlobal('MediaRecorder', GravadorFalso);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('transcrevendo mostra o spinner no lugar do campo, e a falha vira aviso que fecha', async () => {
    recursos = { photos: false, dictation: true };
    let falhar: (err: unknown) => void = () => undefined;
    transcribeAudioMock.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          falhar = reject;
        }),
    );
    const user = userEvent.setup();
    montar();

    await user.click(await screen.findByRole('button', { name: 'Ditar mensagem' }));
    await user.click(await screen.findByRole('button', { name: 'Parar e transcrever' }));
    expect(await screen.findByText('Transcrevendo…')).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Mensagem para o Fatia' }),
    ).not.toBeInTheDocument();

    falhar(new Error('rede'));
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Não deu para transcrever agora. Tente de novo ou digite.');
    expect(screen.getByRole('textbox', { name: 'Mensagem para o Fatia' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fechar o aviso do ditado' }));
    expect(screen.queryByText(/Não deu para transcrever/)).not.toBeInTheDocument();
  });

  it('Cancelar volta ao campo sem transcrever', async () => {
    recursos = { photos: false, dictation: true };
    const user = userEvent.setup();
    montar();

    await user.click(await screen.findByRole('button', { name: 'Ditar mensagem' }));
    await user.click(await screen.findByRole('button', { name: 'Cancelar o ditado' }));

    expect(
      await screen.findByRole('textbox', { name: 'Mensagem para o Fatia' }),
    ).toBeInTheDocument();
    expect(transcribeAudioMock).not.toHaveBeenCalled();
  });
});

describe('ChatScreen — o agente da comunidade (Fase 7c)', () => {
  const ACADEMIA = '7b0e1c2d-3a4b-4c5d-8e6f-112233445566';
  const comAgente = (): ChatAgents => ({
    defaultGroupId: ACADEMIA,
    agents: [
      {
        groupId: ACADEMIA,
        name: 'Treinador Norte',
        communityName: 'Studio Norte',
        avatarUrl: null,
      },
    ],
  });

  it('sem agente de comunidade, não há escolha e o turno vai como sempre', async () => {
    montar();
    await enviar('oi');

    expect(screen.queryByRole('radiogroup', { name: 'Com quem conversar' })).toBeNull();
    expect(corpos[0]).toEqual({ conversationId: CONVERSA, message: 'oi' });
  });

  it('na conversa nova, o agente da comunidade do assento já vem marcado e o turno deixa a API usar o padrão', async () => {
    agentes = comAgente();
    montar();

    const escolha = await screen.findByRole('radiogroup', { name: 'Com quem conversar' });
    expect(within(escolha).getByRole('radio', { name: /Treinador Norte/ })).toBeChecked();
    expect(await screen.findByText('Treinador Norte', { selector: 'strong' })).toBeInTheDocument();

    await enviar('tem plano pra iniciante?');
    expect(corpos[0]).toEqual({ conversationId: CONVERSA, message: 'tem plano pra iniciante?' });
  });

  it('escolher a Fatia manda null, e a conversa nasce com o assistente da Fatia', async () => {
    agentes = comAgente();
    montar();
    const user = userEvent.setup();

    const escolha = await screen.findByRole('radiogroup', { name: 'Com quem conversar' });
    await user.click(within(escolha).getByRole('radio', { name: /Fatia/ }));
    expect(
      await screen.findByText(
        'Peça para registrar refeição, consultar treino ou ver sua evolução.',
      ),
    ).toBeInTheDocument();

    await enviar('oi');
    expect(corpos[0]).toEqual({ conversationId: CONVERSA, message: 'oi', agentGroupId: null });
  });

  it('conversa gravada com o agente mostra o nome no topo e acima de cada resposta, sem escolha', async () => {
    // Escolhido sem ser o padrão: quem diz o agente é a conversa gravada, não a escolha de hoje.
    agentes = { ...comAgente(), defaultGroupId: null };
    conversaGravada = {
      id: CONVERSA,
      title: 'Plano da academia',
      createdAt: '2026-10-17T12:00:00Z',
      updatedAt: '2026-10-17T12:00:00Z',
      agentGroupId: ACADEMIA,
      agent: { groupId: ACADEMIA, name: 'Treinador Norte', avatarUrl: null },
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'tem plano?',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '2026-10-17T12:00:00Z',
        },
        {
          id: 'm2',
          role: 'assistant',
          content: 'Tem o Iniciante 3x.',
          tools: null,
          metadata: { status: 'completed' },
          runId: 'r1',
          review: null,
          createdAt: '2026-10-17T12:00:01Z',
        },
      ],
    };
    montar();

    expect(await screen.findByText('Tem o Iniciante 3x.')).toBeInTheDocument();
    expect(screen.getByText('Treinador Norte', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getAllByText('Treinador Norte').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('radiogroup', { name: 'Com quem conversar' })).toBeNull();
  });

  it('a barra de topo começa outra conversa a um toque, sem abrir a gaveta', async () => {
    montar();
    const barra = screen.getByRole('banner');
    await userEvent.setup().click(within(barra).getByRole('button', { name: 'Nova conversa' }));
    expect(pushMock).toHaveBeenCalledTimes(1);
    const destino = pushMock.mock.calls[0][0] as string;
    expect(destino).toMatch(/^\/chat\/[0-9a-f-]{36}$/);
    expect(destino).not.toBe(`/chat/${CONVERSA}`);
  });

  describe('cartões, estados e ferramentas (#384)', () => {
    const pedido = (mensagem: string, chamadas: { id: string; name: string }[]) => ({
      event: 'updates' as const,
      data: {
        agente: {
          messages: [
            {
              type: 'ai',
              id: mensagem,
              content: '',
              tool_calls: chamadas.map((c) => ({ ...c, args: {} })),
            },
          ],
        },
      },
    });
    const feita = (id: string, name: string) => ({
      event: 'updates' as const,
      data: {
        ferramentas: {
          messages: [{ type: 'tool', id: `t-${id}`, tool_call_id: id, name, content: 'x' }],
        },
      },
    });
    const pausa = (value: unknown) => ({
      event: 'updates' as const,
      data: { __interrupt__: [{ id: 'pausa-1', value }] },
    });
    const fim = (status = 'completed') => ({ event: 'done' as const, data: { status } });

    it('duas consultas seguidas já fecham em "Consultei 2 coisas"', async () => {
      montar();
      await enviar('como foi meu dia?');
      fontes[0].emitir(
        pedido('ai-1', [
          { id: 'c1', name: 'list_meals' },
          { id: 'c2', name: 'get_today_summary' },
        ]),
        feita('c1', 'list_meals'),
        feita('c2', 'get_today_summary'),
        fragmento('ai-2', 'Pronto.'),
        fim(),
      );
      fontes[0].fechar();
      expect(await screen.findByRole('button', { name: 'Consultei 2 coisas' })).toBeInTheDocument();
    });

    it('o "Gravado" com Desfazer que chega depois de o grupo aparecer abre o grupo (#487)', async () => {
      montar();
      await enviar('registra 200 g de frango');
      // As duas chamadas chegam ainda rodando: o grupo nasce ao vivo, sem artefato nenhum.
      fontes[0].emitir(
        pedido('ai-1', [
          { id: 'c1', name: 'list_meals' },
          { id: 'c2', name: 'log_meal' },
        ]),
      );
      await screen.findByRole('button', { name: 'Consultei 2 coisas' });

      fontes[0].emitir(feita('c1', 'list_meals'), feita('c2', 'log_meal'), {
        event: 'artifact',
        data: {
          toolCallId: 'c2',
          kind: 'saved',
          label: 'Gravado',
          at: '2026-11-24T12:00:00Z',
          lines: [{ label: 'Frango grelhado', after: '200 g' }],
          undoable: true,
          autoWriteId: 'w1',
        },
      });
      fontes[0].emitir(fragmento('ai-2', 'Registrei.'), fim());
      fontes[0].fechar();
      await screen.findByText('Registrei.');

      expect(await screen.findByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    });

    it('consulta sem nada fica neutra, "nada encontrado"', async () => {
      montar();
      await enviar('o que comi?');
      fontes[0].emitir(
        pedido('ai-1', [{ id: 'c1', name: 'list_meals' }]),
        feita('c1', 'list_meals'),
        {
          event: 'artifact',
          data: { toolCallId: 'c1', kind: 'report', columns: ['Refeição'], rows: [] },
        },
        fragmento('ai-2', 'Nada hoje.'),
        fim(),
      );
      fontes[0].fechar();
      expect(await screen.findAllByText('Listar refeições · nada encontrado')).not.toHaveLength(0);
      expect(screen.queryByRole('figure')).not.toBeInTheDocument();
    });

    it('o cartão de consulta recolhe numa linha, também na última resposta, e tocar abre (#487)', async () => {
      montar();
      await enviar('quanto comi hoje?');
      fontes[0].emitir(
        pedido('ai-1', [{ id: 'c1', name: 'get_today_summary' }]),
        feita('c1', 'get_today_summary'),
        {
          event: 'artifact',
          data: {
            toolCallId: 'c1',
            kind: 'metric',
            label: 'Calorias de hoje',
            value: 934,
            unit: 'kcal',
          },
        },
        fragmento('ai-2', 'Você comeu 934 kcal.'),
        fim(),
      );
      fontes[0].fechar();
      expect(
        await screen.findByRole('button', { name: /Resumo de hoje · Calorias de hoje/ }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('figure', { name: 'Calorias de hoje' })).not.toBeInTheDocument();

      const user = await enviar('valeu');
      fontes[1].emitir(fragmento('ai-3', 'De nada!'), fim());
      fontes[1].fechar();
      await screen.findByText('De nada!');

      expect(screen.queryByRole('figure', { name: 'Calorias de hoje' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Resumo de hoje · Calorias de hoje/ }));
      expect(screen.getByRole('figure', { name: 'Calorias de hoje' })).toBeInTheDocument();
    });

    it('as fontes da busca recolhem na linha; o só no app, que pede um toque, fica aberto (#487)', async () => {
      montar();
      const user = await enviar('quanto de proteína por kg?');
      fontes[0].emitir(
        pedido('ai-1', [
          { id: 'w1', name: 'web_search' },
          { id: 'a1', name: 'open_in_app' },
        ]),
        feita('w1', 'web_search'),
        {
          event: 'artifact',
          data: {
            toolCallId: 'w1',
            kind: 'sources',
            sources: [
              { title: 'Protein intake', url: 'https://bjsm.bmj.com/x', domain: 'bjsm.bmj.com' },
            ],
          },
        },
        feita('a1', 'open_in_app'),
        {
          event: 'artifact',
          data: {
            toolCallId: 'a1',
            kind: 'app_only',
            tool: 'leave_group',
            title: 'Sair de um grupo',
            params: { groupId: 'g1' },
          },
        },
      );

      const soNoApp = await screen.findByRole('figure', { name: 'Sair de um grupo é pelo app' });
      expect(screen.queryByRole('figure', { name: 'Fontes · 1 site' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Pesquisei na web · 1 site/ }));
      const fontesDaBusca = await screen.findByRole('figure', { name: 'Fontes · 1 site' });
      expect(within(fontesDaBusca).getByRole('link', { name: /Protein intake/ })).toHaveAttribute(
        'href',
        'https://bjsm.bmj.com/x',
      );
      expect(
        await within(soNoApp).findByRole('link', { name: 'Abrir Sobre a comunidade' }),
      ).toHaveAttribute('href', '/community/g1/settings');
    });

    it('a busca pede o aceite com a pergunta à vista; concordar grava o aceite e busca', async () => {
      aceites = {
        ...aceites,
        webSearch: { accepted: false, version: '2026-11-16', acceptedAt: null },
      };
      montar();
      const user = await enviar('quanto de proteína por kg?');
      fontes[0].emitir(
        pedido('ai-1', [{ id: 'w1', name: 'web_search' }]),
        pausa({
          kind: 'web_consent',
          prompt: 'Posso buscar na web?',
          actions: [
            {
              kind: 'web_consent',
              toolCallId: 'w1',
              tool: 'web_search',
              prompt: 'Posso buscar na web?',
              query: 'proteína por kg',
            },
          ],
        }),
        fim('interrupted'),
      );
      fontes[0].fechar();

      const cartao = await screen.findByRole('group', { name: 'Buscar na web?' });
      expect(within(cartao).getByText(/proteína por kg/)).toBeInTheDocument();
      expect(within(cartao).getByText(/não vale para a busca/)).toBeInTheDocument();
      await user.click(within(cartao).getByRole('button', { name: 'Concordo e buscar' }));

      await waitFor(() => expect(corpos).toHaveLength(2));
      expect(acceptAiConsentMock).toHaveBeenCalledWith('web_search');
      expect(corpos[1]).toEqual({
        conversationId: CONVERSA,
        resume: { interruptId: 'pausa-1', value: { approvals: { w1: true }, answers: {} } },
      });
    });

    it('responder sem a web não grava aceite e segue sem buscar', async () => {
      montar();
      const user = await enviar('quanto de proteína por kg?');
      fontes[0].emitir(
        pedido('ai-1', [{ id: 'w1', name: 'web_search' }]),
        pausa({
          kind: 'web_consent',
          prompt: 'Posso buscar na web?',
          actions: [
            { kind: 'web_consent', toolCallId: 'w1', tool: 'web_search', prompt: 'x', query: 'q' },
          ],
        }),
        fim('interrupted'),
      );
      fontes[0].fechar();
      const cartao = await screen.findByRole('group', { name: 'Buscar na web?' });
      await user.click(within(cartao).getByRole('button', { name: 'Responder sem a web' }));
      await waitFor(() => expect(corpos).toHaveLength(2));
      expect(acceptAiConsentMock).not.toHaveBeenCalled();
      expect(corpos[1]).toMatchObject({ resume: { value: { approvals: { w1: false } } } });
    });

    it('a pausa por consultas pergunta "Continuo?" com Continuar e Parar aqui', async () => {
      montar();
      const user = await enviar('analisa meu mês');
      fontes[0].emitir(
        pausa({
          kind: 'continue',
          prompt: 'Já consultei 14 coisas. Continuo?',
          actions: [],
          count: 14,
        }),
        fim('interrupted'),
      );
      fontes[0].fechar();
      const cartao = await screen.findByRole('group', {
        name: 'Já consultei 14 coisas. Continuo?',
      });
      await user.click(within(cartao).getByRole('button', { name: 'Parar aqui' }));
      await waitFor(() => expect(corpos).toHaveLength(2));
      expect(corpos[1]).toMatchObject({ resume: { value: false } });
    });

    it('a pílula de resposta rápida manda o texto dela', async () => {
      montar();
      const user = await enviar('quanto comi hoje?');
      fontes[0].emitir(
        pedido('ai-1', [{ id: 'c1', name: 'get_today_summary' }]),
        feita('c1', 'get_today_summary'),
        fragmento('ai-2', '934 kcal.'),
        fim(),
      );
      fontes[0].fechar();
      await user.click(await screen.findByRole('button', { name: 'E a semana?' }));
      await waitFor(() => expect(corpos).toHaveLength(2));
      expect(corpos[1]).toMatchObject({ message: 'E a semana?' });
    });

    it('sem o aceite do chat, a primeira conversa pede o aceite antes de deixar escrever', async () => {
      aceites = { ...aceites, chat: { accepted: false, version: '2026-11-16', acceptedAt: null } };
      montar();
      const user = userEvent.setup();
      const aviso = await screen.findByRole('dialog', { name: 'Antes de conversar' });
      expect(within(aviso).getByText(/OpenRouter/)).toBeInTheDocument();
      expect(within(aviso).getByRole('link', { name: 'Como tratamos seus dados' })).toHaveAttribute(
        'href',
        '/privacy',
      );
      await user.click(within(aviso).getByRole('button', { name: 'Concordo' }));
      expect(acceptAiConsentMock).toHaveBeenCalledWith('chat');
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Antes de conversar' }),
        ).not.toBeInTheDocument(),
      );
    });

    it('sem saber do aceite (erro ao ler), o campo não aparece e o aceite sim', async () => {
      aceiteFalha = true;
      montar();
      expect(await screen.findByRole('dialog', { name: 'Antes de conversar' })).toBeInTheDocument();
      expect(
        screen.queryByRole('textbox', { name: 'Mensagem para o Fatia' }),
      ).not.toBeInTheDocument();
    });

    it('o ditado recusado por falta de aceite mostra o aceite', async () => {
      recursos = { photos: false, dictation: true };
      class GravadorFalso {
        static isTypeSupported = () => true;
        mimeType = 'audio/webm';
        onstop: (() => void) | null = null;
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        start() {}
        stop() {
          this.ondataavailable?.({ data: new Blob(['a'], { type: this.mimeType }) });
          this.onstop?.();
        }
      }
      vi.stubGlobal('MediaRecorder', GravadorFalso);
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) },
      });
      const { ApiError } =
        await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
      transcribeAudioMock.mockImplementationOnce(async () => {
        // A versão do aceite mudou enquanto a tela estava aberta.
        aceites = {
          ...aceites,
          chat: { accepted: false, version: '2026-11-16', acceptedAt: null },
        };
        throw new ApiError('sem aceite', 403, { code: 'AI_CONSENT_REQUIRED' });
      });
      const user = userEvent.setup();
      montar();
      await user.click(await screen.findByRole('button', { name: 'Ditar mensagem' }));
      await user.click(await screen.findByRole('button', { name: 'Parar e transcrever' }));
      expect(await screen.findByRole('dialog', { name: 'Antes de conversar' })).toBeInTheDocument();
      vi.unstubAllGlobals();
    });

    it('a busca na web saiu do cabeçalho: mora na config da IA, dentro das conversas (#487)', async () => {
      montar();
      const user = userEvent.setup();
      await screen.findByRole('textbox', { name: 'Mensagem para o Fatia' });
      expect(screen.queryByRole('switch', { name: 'Buscar na web' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Configurações da IA' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Conversas' }));
      await user.click(await screen.findByRole('button', { name: 'Configurações da IA' }));
      const chave = await screen.findByRole('switch', { name: /Busca na web/ });
      await user.click(chave);
      expect(setWebSearchEnabledMock).toHaveBeenCalledWith(false);
    });
  });
});
