import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChatConversation,
  ChatStreamFrame,
  ChatTurnRequest,
  StreamChatInit,
} from '@fatia/api-client';

/** A conversa aberta no app (Fase 9e): o que vai ao servidor e o que a tela vê. */

class Fonte {
  private quadros: ChatStreamFrame[] = [];
  private acordar: (() => void) | null = null;
  private fim = false;
  async *gerar(signal?: AbortSignal): AsyncGenerator<ChatStreamFrame> {
    let i = 0;
    for (;;) {
      if (signal?.aborted) return;
      if (i < this.quadros.length) {
        yield this.quadros[i++];
        continue;
      }
      if (this.fim) return;
      await new Promise<void>((r) => {
        this.acordar = r;
        signal?.addEventListener('abort', () => r(), { once: true });
      });
    }
  }
  emitir(...q: ChatStreamFrame[]) {
    this.quadros.push(...q);
    this.acordar?.();
  }
  fechar() {
    this.fim = true;
    this.acordar?.();
  }
}

const fontes: Fonte[] = [];
const turnos: ChatTurnRequest[] = [];
const lives: { id: string; after?: number }[] = [];
let conversa: ChatConversation | null = null;
const stopMock = vi.fn(async (_id: string) => undefined);
const voteMock = vi.fn(async () => undefined);

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  const nova = (init?: StreamChatInit) => {
    const f = new Fonte();
    fontes.push(f);
    return f.gerar(init?.signal);
  };
  return {
    ...actual,
    streamChat: (corpo: ChatTurnRequest, init?: StreamChatInit) => {
      turnos.push(corpo);
      return nova(init);
    },
    joinChatRun: (id: string, init?: StreamChatInit & { after?: number }) => {
      lives.push({ id, after: init?.after });
      return nova(init);
    },
    stopChatRun: (id: string) => stopMock(id),
    sendChatFeedback: voteMock,
    getConversation: async () => {
      if (!conversa) throw new actual.ApiError('Conversa não encontrada.', 404);
      return conversa;
    },
  };
});

const { ChatSession } = await import('../chat-session');
const { ApiError, PHOTO_ONLY_QUESTION } = await import('@fatia/api-client');
const respirar = () => new Promise((r) => setTimeout(r, 0));
const fragmento = (id: string, content: string): ChatStreamFrame => ({
  event: 'messages',
  data: [{ type: 'AIMessageChunk', id, content }, {}],
});

let n = 0;
const sessao = () => new ChatSession(() => `id-${++n}`);

beforeEach(() => {
  fontes.length = 0;
  turnos.length = 0;
  lives.length = 0;
  conversa = null;
});

describe('ChatSession — fotos (ADR 046)', () => {
  const foto = { uri: 'file:///prato.jpg', data: '/9j/2Q==' };

  it('sobe a foto antes do turno, e o turno leva o id e não o base64', async () => {
    const subir = vi.fn(async () => ({ id: 'foto-1', url: 'https://b/ler', width: 1, height: 1 }));
    const s = new ChatSession(() => `id-${++n}`, subir);
    const id = s.startNew();

    void s.send({ text: 'o que tem aqui?', photos: [foto] });
    await respirar();

    expect(subir).toHaveBeenCalledWith(foto);
    expect(turnos[0]).toEqual({
      conversationId: id,
      message: 'o que tem aqui?',
      photoIds: ['foto-1'],
    });
    expect(s.getSnapshot().thread.messages[0]).toMatchObject({
      role: 'user',
      images: ['file:///prato.jpg'],
      photos: 0,
    });
  });

  it('instância sem bucket (503) manda a foto em base64, sem guardar', async () => {
    const subir = vi.fn(async () => {
      throw new ApiError('sem bucket', 503);
    });
    const s = new ChatSession(() => `id-${++n}`, subir);
    const id = s.startNew();

    void s.send({ text: '', photos: [foto] });
    await respirar();

    expect(turnos[0]).toEqual({
      conversationId: id,
      message: PHOTO_ONLY_QUESTION,
      photos: [{ mediaType: 'image/jpeg', data: '/9j/2Q==' }],
    });
  });

  it('parar durante o envio da foto não manda o turno depois', async () => {
    let terminar!: () => void;
    const subir = vi.fn(
      () =>
        new Promise<{ id: string; url: string; width: number; height: number }>((resolve) => {
          terminar = () => resolve({ id: 'foto-1', url: 'u', width: 1, height: 1 });
        }),
    );
    const s = new ChatSession(() => `id-${++n}`, subir);
    s.startNew();
    void s.send({ text: 'o que tem aqui?', photos: [foto] });
    await respirar();

    await s.stop();
    terminar();
    await respirar();
    await respirar();

    expect(turnos).toHaveLength(0);
    expect(s.getSnapshot().thread.running).toBe(false);
  });

  it('trocar de conversa durante o envio da foto não manda o turno na conversa velha nem na nova', async () => {
    let terminar!: () => void;
    const subir = vi.fn(
      () =>
        new Promise<{ id: string; url: string; width: number; height: number }>((resolve) => {
          terminar = () => resolve({ id: 'foto-1', url: 'u', width: 1, height: 1 });
        }),
    );
    const s = new ChatSession(() => `id-${++n}`, subir);
    s.startNew();
    void s.send({ text: 'o que tem aqui?', photos: [foto] });
    await respirar();

    s.startNew();
    terminar();
    await respirar();
    await respirar();

    expect(turnos).toHaveLength(0);
    expect(s.getSnapshot().thread.messages).toEqual([]);
  });

  it('outra falha do envio para o turno e mostra o erro', async () => {
    const subir = vi.fn(async () => {
      throw new ApiError('cheio', 413, { code: 'AI_UNKNOWN_ERROR' });
    });
    const s = new ChatSession(() => `id-${++n}`, subir);
    s.startNew();

    await s.send({ text: 'e esta?', photos: [foto] });

    expect(turnos).toHaveLength(0);
    expect(s.getSnapshot().thread).toMatchObject({
      running: false,
      error: { code: 'AI_UNKNOWN_ERROR' },
    });
  });
});

describe('ChatSession', () => {
  it('conversa nova: manda a mensagem com o agente escolhido e desenha a resposta aos pedaços', async () => {
    const s = sessao();
    const id = s.startNew();
    const enviando = s.send({ text: 'bom dia', agentGroupId: null });
    await respirar();

    expect(turnos[0]).toEqual({ conversationId: id, message: 'bom dia', agentGroupId: null });
    expect(s.getSnapshot().thread.messages[0]).toMatchObject({ role: 'user', text: 'bom dia' });

    fontes[0].emitir(
      { ...fragmento('ai-1', 'Bom '), id: 1 },
      { ...fragmento('ai-1', 'dia!'), id: 2 },
    );
    await respirar();
    expect(s.getSnapshot().thread.messages.at(-1)).toMatchObject({ text: 'Bom dia!' });
    expect(s.getSnapshot().thread.running).toBe(true);

    fontes[0].emitir({ event: 'done', data: { status: 'completed' } });
    fontes[0].fechar();
    await enviando;
    expect(s.getSnapshot().thread.running).toBe(false);

    // Segunda mensagem: a conversa já existe, a escolha do agente não vai mais.
    void s.send({ text: 'e agora?', agentGroupId: 'g-1' });
    await respirar();
    expect(turnos[1]).toEqual({ conversationId: id, message: 'e agora?' });
  });

  it('abrir uma conversa que ainda responde acompanha pelo live, sem reenviar nada', async () => {
    conversa = {
      id: 'c1',
      title: 't',
      createdAt: '',
      updatedAt: '',
      running: true,
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'oi',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '',
        },
      ],
    };
    const s = sessao();
    await s.open('c1');
    await respirar();

    expect(lives).toEqual([{ id: 'c1', after: undefined }]);
    expect(turnos).toHaveLength(0);
    fontes[0].emitir(fragmento('ai-1', 'Olá.'));
    await respirar();
    expect(s.getSnapshot().thread.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('voltar do segundo plano no meio da resposta troca a conexão, a partir do último id', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    fontes[0].emitir({ event: 'start', data: {}, id: 1 }, { ...fragmento('ai-1', 'Olá'), id: 2 });
    await respirar();

    s.reconnect();
    await respirar();

    expect(lives).toEqual([{ id: s.getSnapshot().conversationId, after: 2 }]);
    fontes[1].emitir({ ...fragmento('ai-1', ', tudo bem?'), id: 3 });
    // A conexão antiga, se ainda falar, não escreve mais na tela.
    fontes[0].emitir(fragmento('ai-1', ' DUPLICADO'));
    await respirar();
    expect(s.getSnapshot().thread.messages.at(-1)).toMatchObject({ text: 'Olá, tudo bem?' });
  });

  it('parar vai ao servidor e marca a resposta como parada', async () => {
    const s = sessao();
    const id = s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    fontes[0].emitir(fragmento('ai-1', 'Começando'));
    await respirar();

    await s.stop();

    expect(stopMock).toHaveBeenCalledWith(id);
    expect(s.getSnapshot().thread.running).toBe(false);
    expect(s.getSnapshot().thread.messages.at(-1)).toMatchObject({ stopped: true });
  });

  it('responder uma pausa manda o id dela e o valor', async () => {
    const s = sessao();
    const id = s.startNew();
    void s.send({ text: 'registra 200 g de frango' });
    await respirar();
    fontes[0].emitir(
      {
        event: 'updates',
        data: {
          __interrupt__: [{ id: 'p1', value: { kind: 'confirm', prompt: 'ok?', actions: [] } }],
        },
      },
      { event: 'done', data: { status: 'interrupted' } },
    );
    fontes[0].fechar();
    await respirar();
    expect(s.getSnapshot().thread.interrupt?.id).toBe('p1');

    void s.resume({ approvals: { c1: true } });
    await respirar();
    expect(turnos[1]).toEqual({
      conversationId: id,
      resume: { interruptId: 'p1', value: { approvals: { c1: true } } },
    });
    expect(s.getSnapshot().thread.interrupt).toBeNull();
  });

  it('fila: o que se escreve durante a resposta sai depois dela, uma por vez', async () => {
    const s = sessao();
    const id = s.startNew();
    void s.send({ text: 'primeira' });
    await respirar();
    s.enqueue('segunda');
    s.enqueue('  terceira  ');
    s.enqueue('   ');
    expect(s.getSnapshot().queue.map((q) => q.text)).toEqual(['segunda', 'terceira']);

    fontes[0].emitir({ event: 'done', data: { status: 'completed' } });
    fontes[0].fechar();
    await respirar();
    await respirar();
    expect(turnos.map((t) => t.message)).toEqual(['primeira', 'segunda']);
    expect(turnos[1].conversationId).toBe(id);
    expect(s.getSnapshot().queue.map((q) => q.text)).toEqual(['terceira']);

    fontes[1].emitir({ event: 'done', data: { status: 'completed' } });
    fontes[1].fechar();
    await respirar();
    await respirar();
    expect(turnos.map((t) => t.message)).toEqual(['primeira', 'segunda', 'terceira']);
    expect(s.getSnapshot().queue).toEqual([]);
  });

  it('fila: com uma pausa aberta ela espera, e anda depois da resposta à pausa', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'registra 200 g de frango' });
    await respirar();
    s.enqueue('e o jantar?');
    fontes[0].emitir(
      {
        event: 'updates',
        data: {
          __interrupt__: [{ id: 'p1', value: { kind: 'confirm', prompt: 'ok?', actions: [] } }],
        },
      },
      { event: 'done', data: { status: 'interrupted' } },
    );
    fontes[0].fechar();
    await respirar();
    await respirar();
    expect(turnos).toHaveLength(1);
    expect(s.getSnapshot().queue).toHaveLength(1);

    void s.resume({ approvals: { c1: true } });
    await respirar();
    fontes[1].emitir({ event: 'done', data: { status: 'completed' } });
    fontes[1].fechar();
    await respirar();
    await respirar();
    expect(turnos.at(-1)).toMatchObject({ message: 'e o jantar?' });
  });

  it('fila: tirar um item e trocar de conversa descartam; parar não', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    s.enqueue('fica');
    s.enqueue('sai');
    s.dequeue(s.getSnapshot().queue[1].id);
    expect(s.getSnapshot().queue.map((q) => q.text)).toEqual(['fica']);

    await s.stop();
    await respirar();
    expect(turnos.at(-1)).toMatchObject({ message: 'fica' });

    s.enqueue('da velha');
    s.startNew();
    expect(s.getSnapshot().queue).toEqual([]);
  });

  it('fila: depois de uma resposta com erro ela para; Enviar manda o item, Descartar tira', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'quanto comi?' });
    await respirar();
    s.enqueue('e o jantar?');
    s.enqueue('e amanhã?');
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_QUOTA_EXCEEDED' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();
    await respirar();
    await respirar();

    expect(turnos).toHaveLength(1);
    expect(s.getSnapshot().queuePaused).toBe(true);

    s.dequeue(s.getSnapshot().queue[1].id);
    void s.sendQueued(s.getSnapshot().queue[0].id);
    await respirar();
    expect(turnos.map((t) => t.message)).toEqual(['quanto comi?', 'e o jantar?']);
    expect(s.getSnapshot().queue).toEqual([]);
    expect(s.getSnapshot().queuePaused).toBe(false);
  });

  it('tentar de novo reenvia a mensagem que falhou, sem a citação que estiver no campo', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'quanto comi?' });
    await respirar();
    fontes[0].emitir(
      { event: 'error', data: { code: 'AI_NETWORK_ERROR' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[0].fechar();
    await respirar();
    s.setQuote('um trecho');

    void s.retry();
    await respirar();
    expect(turnos.map((t) => t.message)).toEqual(['quanto comi?', 'quanto comi?']);
    expect(s.getSnapshot().quote).toBe('um trecho');
  });

  it('tentar de novo depois de uma resposta à pausa recarrega a conversa, e não reenvia a pergunta (#545)', async () => {
    const s = sessao();
    const id = s.startNew();
    void s.send({ text: 'comi um pedaço de bolo' });
    await respirar();
    fontes[0].emitir(
      {
        event: 'updates',
        data: {
          __interrupt__: [
            { id: 'p1', value: { kind: 'question', prompt: 'Que tamanho?', actions: [] } },
          ],
        },
      },
      { event: 'done', data: { status: 'interrupted' } },
    );
    fontes[0].fechar();
    await respirar();

    // A resposta à pergunta cai no meio: no servidor, o turno seguiu e parou no cartão de gravar.
    void s.resume({ answers: { q1: '80 g' } });
    await respirar();
    fontes[1].emitir(
      { event: 'error', data: { code: 'AI_NETWORK_ERROR' } },
      { event: 'done', data: { status: 'error' } },
    );
    fontes[1].fechar();
    await respirar();
    const cartao = {
      kind: 'confirm' as const,
      prompt: 'Registrar refeição',
      actions: [
        {
          kind: 'confirm' as const,
          toolCallId: 'w1',
          tool: 'log_meal',
          title: 'Registrar refeição',
          prompt: 'Registrar refeição',
          arguments: {},
        },
      ],
    };
    conversa = {
      id,
      title: 't',
      createdAt: '',
      updatedAt: '',
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'comi um pedaço de bolo',
          tools: null,
          metadata: null,
          runId: null,
          review: null,
          createdAt: '',
        },
        {
          id: 'a1',
          role: 'assistant',
          content: '',
          tools: [{ name: 'log_meal' }],
          metadata: {
            status: 'interrupted',
            interrupt: { id: 'p2', value: cartao },
            toolCalls: [{ id: 'w1', name: 'log_meal' }],
          },
          runId: null,
          review: null,
          createdAt: '',
        },
      ],
    };

    void s.retry();
    await respirar();
    await respirar();

    // Reenviar "comi um pedaço de bolo" abandonaria o cartão e começaria tudo de novo.
    expect(turnos.filter((t) => t.message !== undefined)).toHaveLength(1);
    expect(s.getSnapshot().thread.interrupt).toEqual({ id: 'p2', value: cartao });
    expect(s.getSnapshot().thread.error).toBeNull();
  });

  it('parar: a fila só anda depois que o servidor confirma a parada', async () => {
    let liberar!: () => void;
    stopMock.mockImplementationOnce(
      () => new Promise<undefined>((resolve) => (liberar = () => resolve(undefined))),
    );
    const s = sessao();
    s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    s.enqueue('depois');
    const parando = s.stop();
    await respirar();
    expect(turnos).toHaveLength(1);
    liberar();
    await parando;
    await respirar();
    expect(turnos.map((t) => t.message)).toEqual(['oi', 'depois']);
  });

  it('citar: o trecho vai na frente da próxima mensagem e sai do campo', async () => {
    const s = sessao();
    s.startNew();
    s.setQuote('Frango: 31 g de proteína');
    expect(s.getSnapshot().quote).toBe('Frango: 31 g de proteína');

    void s.send({ text: 'e o peixe?' });
    await respirar();
    expect(turnos[0].message).toBe('> Frango: 31 g de proteína\n\ne o peixe?');
    expect(s.getSnapshot().thread.messages[0]).toMatchObject({ text: turnos[0].message });
    expect(s.getSnapshot().quote).toBeNull();
  });

  it('citar: o item da fila leva a citação dele, e não a que estiver no campo ao sair', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    s.setQuote('trecho A');
    s.enqueue('sobre A');
    s.setQuote('trecho B');

    fontes[0].emitir({ event: 'done', data: { status: 'completed' } });
    fontes[0].fechar();
    await respirar();
    await respirar();
    expect(turnos[1].message).toBe('> trecho A\n\nsobre A');
    expect(s.getSnapshot().quote).toBe('trecho B');

    s.startNew();
    expect(s.getSnapshot().quote).toBeNull();
  });

  it('trocar de conversa no meio da resposta não deixa a anterior escrever na nova', async () => {
    const s = sessao();
    s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    const outra = s.startNew();
    fontes[0].emitir(fragmento('ai-1', 'da conversa velha'));
    await respirar();

    expect(s.getSnapshot().conversationId).toBe(outra);
    expect(s.getSnapshot().thread.messages).toHaveLength(0);
  });
});

describe('ChatSession — motivo do 👎 (#384)', () => {
  it('o motivo vai junto do voto, e a resposta guarda que já foi explicada', async () => {
    voteMock.mockClear();
    const s = sessao();
    const id = s.startNew();
    void s.send({ text: 'oi' });
    await respirar();
    fontes[0].emitir(
      fragmento('ai-1', 'Olá'),
      { event: 'persisted', data: { messageId: 'row-1' } } as unknown as ChatStreamFrame,
      { event: 'done', data: { status: 'completed' } },
    );
    fontes[0].fechar();
    await respirar();

    await s.explainVote('row-1', ['slow'], 'demorou um minuto');

    expect(voteMock).toHaveBeenLastCalledWith(id, 'row-1', {
      review: 'dislike',
      reasons: ['slow'],
      note: 'demorou um minuto',
    });
  });
});

describe('ChatSession — título no topo (prancha IA-Estados, "Título e topo")', () => {
  it('abrir guarda o título da conversa; a nova não tem', async () => {
    conversa = {
      id: 'c-titulo',
      title: 'Registro do almoço',
      createdAt: '2026-11-17T12:00:00.000Z',
      updatedAt: '2026-11-17T12:00:00.000Z',
      messages: [],
    };
    const s = sessao();
    await s.open('c-titulo');
    expect(s.getSnapshot().title).toBe('Registro do almoço');

    s.startNew();
    expect(s.getSnapshot().title).toBeNull();
  });
});
