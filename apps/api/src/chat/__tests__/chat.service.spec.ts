import type { AutoWriteService } from '../auto-write/auto-write.service';
import type { MediaService } from '../../storage/media.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AiConsentService } from '../consent/ai-consent.service';
import { MessageRole } from '@prisma/client';
import { AiQuotaExceededException } from '../../ai/ai-quota';
import { AiAccessService } from '../../ai/ai-access.service';
import type { AiUsageService } from '../../ai/ai-usage.service';
import { AgentStreamError, type AgentStream, type TurnInput } from '../../ai/agent.adapter';
import { HostedAiService } from '../../ai/hosted-ai.service';
import { FakeAgentAdapter } from '../../ai/__tests__/fake-agent.adapter';
import { INSTANCIA_LIBERADA } from '../../billing/ai-entitlement';
import type { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { ChatRunRegistry } from '../chat-run.registry';
import { CHAT_CONTINUE_MESSAGE } from '../dto/chat.dto';
import type { NotificationService, Notice } from '../../notifications/notification.service';
import { ChatService, type DestinoDoStream } from '../chat.service';
import type { MemoryService } from '../memory/memory.service';
import type { GroupAgentService } from '../../sharing/group-agent.service';
import type {
  ConversationService,
  MensagemDoHistorico,
  TurnOutcome,
} from '../conversation.service';

/** A pessoa já aceitou a IA: o portão do aceite tem teste próprio (`hosted-ai.service.spec`). */
const COM_ACEITE = { assertChatConsent: async () => undefined } as unknown as AiConsentService;

/**
 * O turno de chat (#249).
 *
 * O caso que dá nome ao arquivo é o **repasse sem bufferizar**: existe um teste
 * que só passa se o byte do agente chegar ao cliente **antes** de o stream
 * terminar. Uma implementação que junte tudo e escreva no fim continua correta
 * para todos os outros testes daqui — e faz o chat parecer travado, que é
 * exatamente o desperdício que a épica #247 manda evitar.
 *
 * Os dublês são declarados com `satisfies Partial<...>` de propósito: um dublê
 * cuja forma a realidade não tem passa verde justamente sobre a tradução que
 * deveria testar. Aqui, mudar a assinatura do serviço real quebra este arquivo no
 * `tsc`.
 */

const enc = (texto: string) => new TextEncoder().encode(texto);
const dec = (bytes: Uint8Array | string) =>
  typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes);

const USUARIO: CurrentUserPayload = {
  id: 'user-a',
  email: 'a@test.local',
  role: 'USER',
  timezone: 'America/Sao_Paulo',
};

const CONVERSA = '3f1c9a52-6b1e-4d8a-9c2f-0a5e7b3d1c44';

/** Os quadros do protocolo nativo (ADR 023), na forma exata que o agente emite. */
const quadro = (evento: string, dados: unknown) =>
  `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;
const fragmento = (id: string, texto: string) =>
  quadro('messages', [
    { type: 'AIMessageChunk', content: texto, id },
    { langgraph_node: 'agente' },
  ]);
const pedidoDeTool = (id: string, ...nomes: string[]) =>
  quadro('updates', {
    agente: {
      messages: [
        {
          type: 'ai',
          id,
          tool_calls: nomes.map((name, i) => ({ id: `c${i}`, name, args: {} })),
        },
      ],
    },
  });
const pausa = (id: string, value: unknown) => quadro('updates', { __interrupt__: [{ id, value }] });
const completa = (id: string, texto: string) =>
  quadro('messages/complete', [{ type: 'ai', id, content: texto }]);
const fim = (status: string) => quadro('done', { status });
const turnoNovo = (message: string) => ({ conversationId: CONVERSA, message });

/** Deixa o laço de eventos girar — o `await` sozinho não basta para I/O falso. */
const respirar = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Um stream que o teste controla pedaço a pedaço.
 *
 * É o que permite perguntar "o cliente já recebeu isto?" **enquanto** o agente
 * ainda está falando. Com um array pronto não dá para distinguir repasse de
 * acúmulo: os dois terminam com os mesmos bytes escritos.
 */
function canalDoAgente() {
  const fila: Array<Uint8Array | null> = [];
  const aguardando: Array<(valor: Uint8Array | null) => void> = [];
  let cancelado = false;

  const entregar = (valor: Uint8Array | null) => {
    const proximo = aguardando.shift();
    if (proximo) proximo(valor);
    else fila.push(valor);
  };

  const proximo = () =>
    new Promise<Uint8Array | null>((resolve) => {
      const pronto = fila.shift();
      if (pronto !== undefined) resolve(pronto);
      else aguardando.push(resolve);
    });

  const stream: AgentStream = {
    cancel: () => {
      cancelado = true;
      entregar(null);
    },
    async *chunks() {
      for (;;) {
        const valor = await proximo();
        if (valor === null) return;
        yield valor;
      }
    },
  };

  return {
    stream,
    emitir: (texto: string) => entregar(enc(texto)),
    encerrar: () => entregar(null),
    foiCancelado: () => cancelado,
  };
}

function destinoDeTeste() {
  const escritos: string[] = [];
  let fechouCallback: (() => void) | null = null;
  const destino: DestinoDoStream = {
    escrever: (pedaco) => {
      escritos.push(dec(pedaco));
    },
    fim: jest.fn(),
    aoFechar: (callback) => {
      fechouCallback = callback;
    },
  };
  return {
    destino,
    escritos,
    tudo: () => escritos.join(''),
    simularClienteSaindo: () => fechouCallback?.(),
  };
}

function montar(
  opcoes: {
    stream?: AgentStream;
    historico?: MensagemDoHistorico[];
    /** `false` = a conversa ainda não existe (primeira mensagem). */
    existente?: boolean;
    memorias?: { id: string; content: string }[];
    /** Segura o `abrir` até resolver — a janela em que o agente ainda pensa. */
    atrasarAbertura?: Promise<void>;
    /** O agente gravado na conversa que já existe. */
    agentGroupId?: string | null;
    /** As comunidades com agente que esta pessoa pode escolher, e o padrão. */
    agentes?: { padrao: string | null; disponiveis: string[] };
    /** Sem o aceite da primeira conversa (#384). */
    semAceite?: boolean;
    webSearch?: 'off' | 'ask' | 'on';
    toolModes?: { auto: string[]; off: string[] };
    /** Fotos guardadas desta pessoa (ADR 046): id → base64 do JPEG. */
    fotosGuardadas?: Record<string, string>;
  } = {},
) {
  const canal = canalDoAgente();
  const stream = opcoes.stream ?? canal.stream;
  const chamadas: TurnInput[] = [];

  const conversas = {
    find: jest.fn(async (_userId: string, id: string) =>
      opcoes.existente === false
        ? null
        : {
            id,
            userId: 'user-a',
            title: 't',
            agentGroupId: opcoes.agentGroupId ?? null,
            kind: 'MEMBER' as const,
            staffGroupId: null,
            createdAt: new Date(0),
            updatedAt: new Date(0),
          },
    ),
    historicoParaOAgente: jest.fn(
      async (_userId: string, _id: string): Promise<MensagemDoHistorico[]> =>
        opcoes.historico ?? [],
    ),
    clearPauses: jest.fn(async (_userId: string, _id: string): Promise<void> => undefined),
    iniciarTurno: jest.fn(
      async (
        _u: string,
        id: string,
        _t: string,
        _f?: number,
        _a?: string | null,
        _ids?: string[],
      ) => ({
        conversationId: id,
      }),
    ),
    titularSeProvisorio: jest.fn(
      async (_u: string, _c: string, _p: string, _t: string): Promise<void> => undefined,
    ),
    completeTurn: jest.fn(
      async (
        _userId: string,
        _conversationId: string,
        _resposta: TurnOutcome,
      ): Promise<string | null> => 'linha-1',
    ),
  } satisfies Partial<ConversationService>;

  const agent = new FakeAgentAdapter();
  agent.openTurn.mockImplementation(async (entrada: TurnInput): Promise<AgentStream> => {
    chamadas.push(entrada);
    if (opcoes.atrasarAbertura) await opcoes.atrasarAbertura;
    return stream;
  });

  const uso = {
    assertDentroDaCota: jest.fn(async (_userId: string): Promise<void> => undefined),
    record: jest.fn(
      async (
        _userId: string,
        _entrada: {
          feature: string;
          model: string | null;
          units: Record<string, unknown>;
          paidBy: string;
          groupId: string | null;
        },
      ): Promise<void> => undefined,
    ),
  } satisfies Partial<AiUsageService>;

  const memorias = {
    list: jest.fn(async (_userId: string) =>
      (opcoes.memorias ?? []).map((m) => ({ ...m, category: null, createdAt: new Date(0) })),
    ),
  } satisfies Partial<MemoryService>;

  // O portão real (plano antes de cota) com a instância liberada: os testes
  // daqui são do repasse; o 402 do Free está no `chat.http.spec.ts`.
  const acesso = new AiAccessService(
    { aiTierForUser: async () => INSTANCIA_LIBERADA, exigePlano: () => false },
    uso as unknown as AiUsageService,
  );

  const disponiveis = opcoes.agentes?.disponiveis ?? [];
  const persona = (groupId: string) => ({
    groupId,
    name: `Agente ${groupId}`,
    community: `Comunidade ${groupId}`,
    instructions: 'Fale de treino.',
  });
  const agentes = {
    listForChat: jest.fn(async (_userId: string, _seat: string | null) => ({
      defaultGroupId: opcoes.agentes?.padrao ?? null,
      agents: [],
    })),
    assertSelectable: jest.fn(async (_userId: string, groupId: string) => {
      if (!disponiveis.includes(groupId)) throw new NotFoundException('Agente não encontrado');
    }),
    personaFor: jest.fn(async (_userId: string, groupId: string | null) =>
      groupId && disponiveis.includes(groupId) ? persona(groupId) : null,
    ),
  } satisfies Partial<GroupAgentService>;

  const aceites = {
    assertChatConsent: jest.fn(async (_userId: string): Promise<void> => {
      if (opcoes.semAceite) {
        throw new ForbiddenException({ code: 'AI_CONSENT_REQUIRED', message: 'aceite' });
      }
    }),
    webSearchMode: jest.fn(async (_userId: string) => opcoes.webSearch ?? 'off'),
  } satisfies Partial<AiConsentService>;
  const autoWrites = {
    turnModes: jest.fn(async (_userId: string) => opcoes.toolModes ?? { auto: [], off: [] }),
  } satisfies Partial<AutoWriteService>;
  const guardadas = opcoes.fotosGuardadas ?? {};
  const midia = {
    chatPhotosForTurn: jest.fn(async (_userId: string, ids: string[]) =>
      ids.map((id) => {
        if (!(id in guardadas)) throw new NotFoundException('Foto não encontrada.');
        return { mediaType: 'image/jpeg' as const, data: guardadas[id] };
      }),
    ),
  } satisfies Partial<MediaService>;

  const runs = new ChatRunRegistry();
  const avisos = { notify: jest.fn((_ids: readonly string[], _notice: Notice) => undefined) };
  const hostedAi = new HostedAiService(acesso, uso as unknown as AiUsageService, agent, COM_ACEITE);
  const service = new ChatService(
    conversas as unknown as ConversationService,
    hostedAi,
    memorias as unknown as MemoryService,
    acesso,
    agentes as unknown as GroupAgentService,
    runs,
    avisos as unknown as NotificationService,
    midia as unknown as MediaService,
    aceites as unknown as AiConsentService,
    autoWrites as unknown as AutoWriteService,
  );

  return {
    service,
    conversas,
    agent,
    uso,
    canal,
    agentes,
    midia,
    runs,
    avisos,
    chamadasAoAgente: chamadas,
  };
}

beforeEach(() => {
  // O turno grava com `catch` e loga a falha; sem silenciar, o teste do caminho
  // triste enche a saída de ruído vermelho que não é falha.
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('ChatService — repasse do SSE', () => {
  it('escreve o pedaço no cliente ANTES de o stream terminar', async () => {
    const { service, canal } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'token-do-usuario', saida.destino);
    await respirar();

    canal.emitir(fragmento('ai-1', 'Boa '));
    await respirar();

    // O ponto do arquivo inteiro: aqui o agente AINDA está falando. Uma
    // implementação que acumulasse para escrever no fim não teria escrito nada
    // neste instante, e esta linha ficaria vermelha.
    expect(saida.tudo()).toContain('"Boa "');

    canal.emitir(fragmento('ai-1', 'tarde'));
    await respirar();
    expect(saida.tudo()).toContain('"tarde"');

    canal.encerrar();
    await turno;
  });

  it('repassa os bytes do agente sem reescrever o envelope', async () => {
    const { service, canal } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(pedidoDeTool('ai-1', 'log_meal'));
    canal.encerrar();
    await turno;

    expect(saida.tudo()).toContain(pedidoDeTool('ai-1', 'log_meal'));
  });

  it('fecha com `persisted`, ligando o id da tela à linha do banco', async () => {
    const { service, canal } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Oi!'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    // Depois do `done` do agente: é o último quadro, e o voto da tela depende dele.
    expect(saida.escritos.at(-1)).toMatch(/^id: \d+\n/);
    expect(
      saida.escritos
        .at(-1)
        ?.endsWith(quadro('persisted', { messageId: 'ai-1', assistantMessageId: 'linha-1' })),
    ).toBe(true);
  });

  it('o cliente ir embora NÃO corta o turno: a resposta termina e é gravada (ADR 035)', async () => {
    const { service, canal, conversas } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você comeu '));
    await respirar();
    saida.simularClienteSaindo();
    canal.emitir(fragmento('ai-1', 'arroz.'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(canal.foiCancelado()).toBe(false);
    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta.status).toBe('completed');
    expect(resposta.texto).toBe('Você comeu arroz.');
    // Quem saiu não recebe mais nada depois de sair.
    expect(saida.tudo()).not.toContain('arroz.');
  });

  it('quem volta pelo `live` recebe o que perdeu, a partir do último número que tinha', async () => {
    const { service, canal, runs } = montar();
    const primeira = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', primeira.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você comeu '));
    await respirar();
    const ultimo = Number(/id: (\d+)/.exec(primeira.tudo())?.[1]);
    primeira.simularClienteSaindo();
    canal.emitir(fragmento('ai-1', 'arroz.'));
    await respirar();

    const recebidos: string[] = [];
    runs.find(USUARIO.id, CONVERSA)!.subscribe(ultimo, {
      write: (t) => recebidos.push(t),
      end: () => recebidos.push('<fim>'),
    });
    expect(recebidos.join('')).toContain('"arroz."');
    expect(recebidos.join('')).not.toContain('"Você comeu "');

    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;
    expect(recebidos.at(-1)).toBe('<fim>');
    expect(recebidos.join('')).toContain('event: persisted');
  });

  it('quem saiu antes do fim recebe o aviso de resposta pronta, sem nada da conversa', async () => {
    const { service, canal, avisos } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('quanto pesei?'), 'tok', saida.destino);
    await respirar();
    saida.simularClienteSaindo();
    canal.emitir(fragmento('ai-1', 'Você pesou 82 kg.'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(avisos.notify).toHaveBeenCalledTimes(1);
    const [ids, aviso] = avisos.notify.mock.calls[0];
    expect(ids).toEqual([USUARIO.id]);
    expect(aviso).toEqual({
      kind: 'CHAT',
      title: 'Fatia',
      body: 'Sua resposta está pronta.',
      url: `/chat/${CONVERSA}`,
    });
    expect(JSON.stringify(aviso)).not.toMatch(/82|pesei/);
  });

  it('quem ficou até o fim, ou parou, ou viu dar erro, não recebe aviso', async () => {
    const ficou = montar();
    const turno = ficou.service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    ficou.canal.emitir(fim('completed'));
    ficou.canal.encerrar();
    await turno;
    expect(ficou.avisos.notify).not.toHaveBeenCalled();

    const parou = montar();
    const saida = destinoDeTeste();
    const t2 = parou.service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    saida.simularClienteSaindo();
    parou.service.stop(USUARIO.id, CONVERSA);
    await t2;
    expect(parou.avisos.notify).not.toHaveBeenCalled();

    const erro = montar();
    const saida3 = destinoDeTeste();
    const t3 = erro.service.converse(USUARIO, turnoNovo('oi'), 'tok', saida3.destino);
    await respirar();
    saida3.simularClienteSaindo();
    erro.canal.emitir(fim('error'));
    erro.canal.encerrar();
    await t3;
    expect(erro.avisos.notify).not.toHaveBeenCalled();
  });

  it('parar corta o upstream, grava `stopped` e fecha o fio com done stopped', async () => {
    const { service, canal, conversas } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você comeu '));
    await respirar();
    await expect(service.stop(USUARIO.id, CONVERSA)).resolves.toBe(true);
    await turno;

    expect(canal.foiCancelado()).toBe(true);
    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta.status).toBe('stopped');
    expect(resposta.texto).toBe('Você comeu ');
    expect(saida.tudo()).toContain(fim('stopped'));
  });

  it('parar só volta depois de o turno fechar: a próxima mensagem não esbarra no 409', async () => {
    const { service, canal, agent } = montar();

    void service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você comeu '));
    await respirar();
    await expect(service.stop(USUARIO.id, CONVERSA)).resolves.toBe(true);

    void service
      .converse(USUARIO, turnoNovo('de novo'), 'tok', destinoDeTeste().destino)
      .catch(() => undefined);
    await respirar();
    expect(agent.openTurn).toHaveBeenCalledTimes(2);
  });

  it('parar ANTES de o agente responder corta assim que ele abre', async () => {
    const canal = canalDoAgente();
    let aceitarOTurno!: () => void;
    const abriu = new Promise<void>((resolve) => {
      aceitarOTurno = resolve;
    });
    const { service } = montar({ stream: canal.stream, atrasarAbertura: abriu });
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();

    service.stop(USUARIO.id, CONVERSA);
    aceitarOTurno();
    await turno;

    expect(canal.foiCancelado()).toBe(true);
  });

  it('segundo turno na mesma conversa enquanto a primeira responde é 409, sem chamar o agente', async () => {
    const { service, canal, agent } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    await expect(
      service.converse(USUARIO, turnoNovo('de novo'), 'tok', destinoDeTeste().destino),
    ).rejects.toThrow(ConflictException);
    expect(agent.openTurn).toHaveBeenCalledTimes(1);

    canal.encerrar();
    await turno;
  });

  it('falha antes do primeiro byte libera a conversa para a próxima tentativa', async () => {
    const { service, agent, runs } = montar();
    agent.openTurn.mockRejectedValueOnce(new Error('fora do ar'));

    await expect(
      service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino),
    ).rejects.toThrow('fora do ar');
    expect(runs.find(USUARIO.id, CONVERSA)).toBeNull();
  });
});

describe('ChatService — ordem das guardas', () => {
  it('conversa alheia recusa sem chamar o agente', async () => {
    const { service, agent, uso, conversas } = montar();
    conversas.find.mockRejectedValueOnce(new NotFoundException('Conversa não encontrada.'));
    const saida = destinoDeTeste();

    await expect(service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino)).rejects.toThrow(
      NotFoundException,
    );

    // Recusar depois de gastar seria recusar tarde: o dinheiro já teria saído.
    expect(agent.openTurn).not.toHaveBeenCalled();
    expect(uso.assertDentroDaCota).not.toHaveBeenCalled();
    // A recusa chega como 404 de verdade, não como um 200 com erro dentro.
    expect(saida.escritos).toEqual([]);
  });

  it('retomada numa conversa que não existe é 404, sem chamar o agente', async () => {
    const { service, agent } = montar({ existente: false });
    const saida = destinoDeTeste();

    await expect(
      service.converse(
        USUARIO,
        { conversationId: CONVERSA, resume: { interruptId: 'p1', value: true } },
        'tok',
        saida.destino,
      ),
    ).rejects.toThrow(NotFoundException);
    expect(agent.openTurn).not.toHaveBeenCalled();
  });

  it('mensagem e retomada juntas é 400', async () => {
    const { service, agent } = montar();
    await expect(
      service.converse(
        USUARIO,
        { conversationId: CONVERSA, message: 'oi', resume: { interruptId: 'p1', value: true } },
        'tok',
        destinoDeTeste().destino,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(agent.openTurn).not.toHaveBeenCalled();
  });

  it('cota estourada recusa antes de chamar o agente', async () => {
    const { service, agent, uso, conversas } = montar();
    uso.assertDentroDaCota.mockRejectedValueOnce(
      new AiQuotaExceededException({
        allowed: false,
        scope: 'user',
        spentMicros: 10,
        limitMicros: 10,
        resetsAt: new Date('2026-08-07T00:00:00Z'),
      }),
    );
    const saida = destinoDeTeste();

    await expect(service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino)).rejects.toThrow(
      AiQuotaExceededException,
    );

    expect(agent.openTurn).not.toHaveBeenCalled();
    expect(conversas.iniciarTurno).not.toHaveBeenCalled();
    expect(saida.escritos).toEqual([]);
  });

  it('agente fora do ar não deixa a pergunta órfã no histórico', async () => {
    const { service, agent, conversas } = montar();
    agent.openTurn.mockRejectedValueOnce(new Error('conexão recusada'));

    await expect(
      service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino),
    ).rejects.toThrow();

    expect(conversas.iniciarTurno).not.toHaveBeenCalled();
    expect(conversas.clearPauses).not.toHaveBeenCalled();
  });

  it('manda o Bearer, a conversa, o histórico e as memórias junto da mensagem nova', async () => {
    const { service, canal, chamadasAoAgente } = montar({
      historico: [{ role: MessageRole.user, content: 'anterior' }],
      memorias: [{ id: 'm1', content: 'É vegetariana.' }],
    });

    const turno = service.converse(
      USUARIO,
      turnoNovo('e agora?'),
      'token-do-usuario',
      destinoDeTeste().destino,
    );
    await respirar();
    canal.encerrar();
    await turno;

    expect(chamadasAoAgente[0]).toEqual({
      bearer: 'token-do-usuario',
      timezone: 'America/Sao_Paulo',
      conversationId: CONVERSA,
      message: 'e agora?',
      history: [{ role: MessageRole.user, content: 'anterior' }],
      memories: [{ id: 'm1', content: 'É vegetariana.' }],
      webSearch: 'off',
      toolModes: { auto: [], off: [] },
      runToken: expect.any(String),
    });
  });

  it('sem o aceite da primeira conversa recusa com 403, sem abrir o agente nem gravar (#384)', async () => {
    const { service, agent, conversas } = montar({ semAceite: true });
    await expect(
      service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino),
    ).rejects.toThrow(ForbiddenException);
    expect(agent.openTurn).not.toHaveBeenCalled();
    expect(conversas.iniciarTurno).not.toHaveBeenCalled();
  });

  it('manda ao agente se a busca na web está desligada, pede aceite ou está liberada (#384)', async () => {
    const { service, canal, chamadasAoAgente } = montar({ webSearch: 'ask' });
    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.encerrar();
    await turno;
    expect(chamadasAoAgente[0].webSearch).toBe('ask');
  });

  it('manda ao agente de onde a pessoa fala, só para o trace (#546)', async () => {
    const { service, canal, chamadasAoAgente } = montar();
    const turno = service.converse(
      USUARIO,
      turnoNovo('oi'),
      'tok',
      destinoDeTeste().destino,
      'app',
    );
    await respirar();
    canal.encerrar();
    await turno;
    expect(chamadasAoAgente[0].client).toBe('app');
  });

  it('manda ao agente o modo por categoria do turno: o que grava sozinho e o que sai (#385)', async () => {
    const toolModes = { auto: ['log_water'], off: ['save_memory'] };
    const { service, canal, chamadasAoAgente } = montar({ toolModes });
    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.encerrar();
    await turno;
    expect(chamadasAoAgente[0].toolModes).toEqual(toolModes);
  });

  it('manda ao agente o token do turno, que só vale enquanto o turno corre (#385)', async () => {
    const { service, canal, chamadasAoAgente, runs } = montar();
    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    const token = chamadasAoAgente[0].runToken as string;
    expect(runs.active(USUARIO.id, CONVERSA, token)).not.toBeNull();
    canal.encerrar();
    await turno;
    expect(runs.active(USUARIO.id, CONVERSA, token)).toBeNull();
  });

  it('"Continuar" e retomada seguem a mesma resposta da pessoa; mensagem nova abre outra (#385)', async () => {
    const pedidos: { continues?: boolean }[] = [];
    for (const dto of [
      turnoNovo('registra tudo'),
      turnoNovo(CHAT_CONTINUE_MESSAGE),
      { conversationId: CONVERSA, resume: { interruptId: 'i-1', value: { approved: true } } },
    ]) {
      const { service, canal, runs } = montar();
      const start = jest.spyOn(runs, 'start');
      const turno = service.converse(USUARIO, dto, 'tok', destinoDeTeste().destino);
      await respirar();
      canal.encerrar();
      await turno;
      pedidos.push(start.mock.calls[0][2] ?? {});
    }
    expect(pedidos.map((p) => !!p.continues)).toEqual([false, true, true]);
  });

  it('conversa nova vai ao agente com o histórico vazio, e nasce com o id do PWA', async () => {
    const { service, canal, chamadasAoAgente, conversas } = montar({ existente: false });

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.encerrar();
    await turno;

    expect(chamadasAoAgente[0].history).toEqual([]);
    expect(conversas.historicoParaOAgente).not.toHaveBeenCalled();
    expect(conversas.iniciarTurno).toHaveBeenCalledWith('user-a', CONVERSA, 'oi', 0, null, []);
  });

  describe('fotos guardadas no bucket (ADR 046)', () => {
    const FOTO = '0b3c1f9e-8d7a-4c21-9f4e-2a6b5c7d8e90';

    it('a foto vai ao agente em base64 e fica ligada à mensagem da pessoa', async () => {
      const m = montar({ fotosGuardadas: { [FOTO]: 'anBlZw==' } });

      const turno = m.service.converse(
        USUARIO,
        { ...turnoNovo('o que tem neste prato?'), photoIds: [FOTO] },
        'tok',
        destinoDeTeste().destino,
      );
      await respirar();
      m.canal.encerrar();
      await turno;

      expect(m.midia.chatPhotosForTurn).toHaveBeenCalledWith('user-a', [FOTO]);
      expect(m.chamadasAoAgente[0]).toHaveProperty('photos', [
        { mediaType: 'image/jpeg', data: 'anBlZw==' },
      ]);
      // A contagem de `metadata.photos` é só da foto que não fica guardada.
      expect(m.conversas.iniciarTurno).toHaveBeenCalledWith(
        'user-a',
        CONVERSA,
        'o que tem neste prato?',
        0,
        null,
        [FOTO],
      );
    });

    it('foto de outra pessoa é 404 antes de abrir o agente e de gravar a mensagem', async () => {
      const m = montar({ fotosGuardadas: {} });

      await expect(
        m.service.converse(
          USUARIO,
          { ...turnoNovo('e esta?'), photoIds: [FOTO] },
          'tok',
          destinoDeTeste().destino,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(m.chamadasAoAgente).toHaveLength(0);
      expect(m.conversas.iniciarTurno).not.toHaveBeenCalled();
    });

    it('foto guardada não acompanha a resposta a uma pausa', async () => {
      const m = montar({ fotosGuardadas: { [FOTO]: 'anBlZw==' } });

      await expect(
        m.service.converse(
          USUARIO,
          {
            conversationId: CONVERSA,
            resume: { interruptId: 'p1', value: 'sim' },
            photoIds: [FOTO],
          },
          'tok',
          destinoDeTeste().destino,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(m.midia.chatPhotosForTurn).not.toHaveBeenCalled();
    });

    it('somadas as duas formas, passa de três fotos e é 400', async () => {
      const ids = [
        FOTO,
        '1b3c1f9e-8d7a-4c21-9f4e-2a6b5c7d8e90',
        '2b3c1f9e-8d7a-4c21-9f4e-2a6b5c7d8e90',
      ];
      const m = montar({ fotosGuardadas: Object.fromEntries(ids.map((id) => [id, 'eA=='])) });

      await expect(
        m.service.converse(
          USUARIO,
          {
            ...turnoNovo('e estas?'),
            photoIds: ids,
            photos: [{ mediaType: 'image/jpeg', data: '/9j/2Q==' }],
          },
          'tok',
          destinoDeTeste().destino,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(m.midia.chatPhotosForTurn).not.toHaveBeenCalled();
    });
  });

  it('a retomada vai ao agente sem mensagem e não grava fala da pessoa', async () => {
    const { service, canal, chamadasAoAgente, conversas } = montar();

    const turno = service.converse(
      USUARIO,
      {
        conversationId: CONVERSA,
        resume: { interruptId: 'p1', value: { approvals: { c0: true } } },
      },
      'tok',
      destinoDeTeste().destino,
    );
    await respirar();
    canal.encerrar();
    await turno;

    expect(chamadasAoAgente[0]).toMatchObject({
      resume: { interruptId: 'p1', value: { approvals: { c0: true } } },
    });
    expect(chamadasAoAgente[0].message).toBeUndefined();
    expect(conversas.iniciarTurno).not.toHaveBeenCalled();
    // A pausa anterior está resolvida: o card não pode voltar depois de um F5.
    expect(conversas.clearPauses).toHaveBeenCalledWith('user-a', CONVERSA);
  });
});

describe('ChatService — o agente da comunidade (Fase 7c)', () => {
  const ACADEMIA = '7b0e1c2d-3a4b-4c5d-8e6f-112233445566';
  const OUTRA = '0a9b8c7d-6e5f-4a3b-9c2d-665544332211';

  async function turno(
    m: ReturnType<typeof montar>,
    dto: { conversationId: string; message: string; agentGroupId?: string | null },
  ) {
    const t = m.service.converse(USUARIO, dto, 'tok', destinoDeTeste().destino);
    await respirar();
    m.canal.encerrar();
    await t;
  }

  it('conversa nova sem escolha vai com o agente da comunidade do assento, e grava a escolha', async () => {
    const m = montar({ existente: false, agentes: { padrao: ACADEMIA, disponiveis: [ACADEMIA] } });
    await turno(m, turnoNovo('oi'));

    expect(m.chamadasAoAgente[0].persona).toEqual(
      expect.objectContaining({ groupId: ACADEMIA, instructions: 'Fale de treino.' }),
    );
    expect(m.conversas.iniciarTurno).toHaveBeenCalledWith(
      'user-a',
      CONVERSA,
      'oi',
      0,
      ACADEMIA,
      [],
    );
  });

  it('null escolhe o assistente da Fatia mesmo com um padrão, e o turno vai sem persona', async () => {
    const m = montar({ existente: false, agentes: { padrao: ACADEMIA, disponiveis: [ACADEMIA] } });
    await turno(m, { ...turnoNovo('oi'), agentGroupId: null });

    expect(m.chamadasAoAgente[0]).not.toHaveProperty('persona');
    expect(m.conversas.iniciarTurno).toHaveBeenCalledWith('user-a', CONVERSA, 'oi', 0, null, []);
  });

  it('agente de comunidade em que a pessoa não está é 404, antes de abrir o agente e de gravar', async () => {
    const m = montar({ existente: false, agentes: { padrao: null, disponiveis: [ACADEMIA] } });

    await expect(
      m.service.converse(
        USUARIO,
        { ...turnoNovo('oi'), agentGroupId: OUTRA },
        'tok',
        destinoDeTeste().destino,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(m.agent.openTurn).not.toHaveBeenCalled();
    expect(m.conversas.iniciarTurno).not.toHaveBeenCalled();
  });

  it('conversa que já existe segue com o agente gravado, e ignora outra escolha no corpo', async () => {
    const m = montar({
      agentGroupId: ACADEMIA,
      agentes: { padrao: null, disponiveis: [ACADEMIA, OUTRA] },
    });
    await turno(m, { ...turnoNovo('e agora?'), agentGroupId: OUTRA });

    expect(m.chamadasAoAgente[0].persona?.groupId).toBe(ACADEMIA);
    expect(m.agentes.assertSelectable).not.toHaveBeenCalled();
  });

  it('quem saiu da comunidade (ou cujo dono desligou o agente) volta ao assistente da Fatia na mesma conversa', async () => {
    const m = montar({ agentGroupId: ACADEMIA, agentes: { padrao: null, disponiveis: [] } });
    await turno(m, turnoNovo('ainda está aí?'));

    expect(m.agentes.personaFor).toHaveBeenCalledWith('user-a', ACADEMIA);
    expect(m.chamadasAoAgente[0]).not.toHaveProperty('persona');
  });
});

describe('ChatService — o que fica no banco', () => {
  it('junta os fragmentos de uma mensagem, e a completa tem a palavra final', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(quadro('start', { conversationId: CONVERSA, runId: 'run-9' }));
    canal.emitir(fragmento('ai-1', 'Boa '));
    canal.emitir(fragmento('ai-1', 'tar'));
    // O stream pode ter perdido um pedaço; o estado do grafo é a verdade.
    canal.emitir(completa('ai-1', 'Boa tarde!'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn).toHaveBeenCalledWith('user-a', CONVERSA, {
      texto: 'Boa tarde!',
      tools: [],
      status: 'completed',
      pausa: null,
      runId: 'run-9',
      toolCalls: [],
      toolResults: [],
      artifacts: {},
    });
  });

  it('não grava o raciocínio do modelo como resposta — ele é só da tela', async () => {
    const { service, canal, conversas } = montar();
    const raciocinio = { type: 'reasoning', reasoning: 'Preciso somar os itens.', index: 0 };

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(
      quadro('messages', [
        { type: 'AIMessageChunk', content: [raciocinio], id: 'ai-1' },
        { langgraph_node: 'agente' },
      ]),
    );
    canal.emitir(fragmento('ai-1', 'Você comeu 640 kcal.'));
    canal.emitir(
      quadro('messages/complete', [
        {
          type: 'ai',
          id: 'ai-1',
          content: [raciocinio, { type: 'text', text: 'Você comeu 640 kcal.' }],
        },
      ]),
    );
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].texto).toBe('Você comeu 640 kcal.');
  });

  it('guarda o nome de cada tool uma vez e o texto das duas voltas do modelo', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Vou consultar.'));
    canal.emitir(pedidoDeTool('ai-1', 'list_meals', 'get_streak', 'list_meals'));
    canal.emitir(fragmento('ai-2', 'Você comeu arroz.'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta.tools).toEqual([{ name: 'list_meals' }, { name: 'get_streak' }]);
    expect(resposta.texto).toBe('Vou consultar.\n\nVocê comeu arroz.');
  });

  it('grava a pausa, para o card voltar depois de um F5', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('almocei'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(pedidoDeTool('ai-1', 'log_meal'));
    const valor = { kind: 'confirm', actions: [{ toolCallId: 'c0', tool: 'log_meal' }] };
    canal.emitir(pausa('pausa-1', valor));
    canal.emitir(fim('interrupted'));
    canal.encerrar();
    await turno;

    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta.status).toBe('interrupted');
    expect(resposta.pausa).toEqual({ id: 'pausa-1', value: valor });
  });

  it('turno que terminou sem pausa não grava pausa, mesmo que o fluxo tenha tido uma', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(pausa('pausa-1', { kind: 'question' }));
    canal.emitir(fim('error'));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].pausa).toBeNull();
  });

  it('grava o parcial e fecha com error + done quando o stream quebra no meio', async () => {
    const { service, conversas } = montar({
      stream: {
        cancel: () => undefined,
        async *chunks() {
          yield enc(fragmento('ai-1', 'Você comeu'));
          throw new AgentStreamError('AGENT_STREAM_INTERRUPTED', 'Interrompida.');
        },
      },
    });
    const saida = destinoDeTeste();

    await service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);

    expect(conversas.completeTurn.mock.calls[0][2]).toMatchObject({
      texto: 'Você comeu',
      status: 'error',
    });
    expect(saida.tudo()).toContain(
      quadro('error', { code: 'AGENT_STREAM_INTERRUPTED', message: 'Interrompida.' }),
    );
    // A garantia do fio: `done` é sempre o último evento do agente.
    expect(saida.tudo()).toContain(quadro('done', { status: 'error' }));
    expect(saida.destino.fim).toHaveBeenCalled();
  });

  it('erro inesperado no meio do stream vira evento, e não exceção relançada', async () => {
    const { service } = montar({
      stream: {
        cancel: () => undefined,
        async *chunks() {
          yield enc(fragmento('ai-1', 'a'));
          throw new TypeError('defeito');
        },
      },
    });
    const saida = destinoDeTeste();

    await service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);

    expect(saida.tudo()).toContain('CHAT_INTERNAL_ERROR');
  });

  it('ignora quadro com `data` que não é JSON em vez de derrubar o turno', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir('event: messages\ndata: {nao-e-json\n\n');
    canal.emitir(fragmento('ai-1', 'ok'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].texto).toBe('ok');
  });
});

describe('ChatService — o título da conversa', () => {
  it('conversa nova ganha o nome do agente, com o custo no livro-caixa', async () => {
    const { service, canal, agent, conversas, uso } = montar({ existente: false });
    agent.title.mockResolvedValueOnce({
      title: 'Almoço com frango',
      usage: { model: 'm', inputUnits: 40, outputUnits: 5 },
    });

    const turno = service.converse(
      USUARIO,
      turnoNovo('registra 200 g de frango'),
      'tok',
      destinoDeTeste().destino,
    );
    await respirar();
    canal.encerrar();
    await turno;
    await respirar();

    expect(agent.title).toHaveBeenCalledWith('registra 200 g de frango', 'user-a');
    expect(conversas.titularSeProvisorio).toHaveBeenCalledWith(
      'user-a',
      CONVERSA,
      'registra 200 g de frango',
      'Almoço com frango',
    );
    expect(uso.record).toHaveBeenCalledWith('user-a', {
      feature: 'chat_title',
      paidBy: 'INSTANCE',
      groupId: null,
      model: 'm',
      units: { inputUnits: 40, outputUnits: 5 },
    });
  });

  it('conversa que já existe não é renomeada a cada mensagem', async () => {
    const { service, canal, agent } = montar();

    const turno = service.converse(
      USUARIO,
      turnoNovo('e amanhã?'),
      'tok',
      destinoDeTeste().destino,
    );
    await respirar();
    canal.encerrar();
    await turno;

    expect(agent.title).not.toHaveBeenCalled();
  });

  it('falha no título não derruba o turno', async () => {
    const { service, canal, agent } = montar({ existente: false });
    agent.title.mockRejectedValueOnce(new Error('agente caiu'));
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Oi!'));
    canal.encerrar();
    await turno;

    expect(saida.tudo()).toContain('"Oi!"');
  });
});

describe('ChatService — o que vai para o livro-caixa', () => {
  const uso = (dados: Record<string, unknown>) => quadro('usage', dados);

  it('registra o custo com o modelo e as unidades que o agente reportou', async () => {
    const { service, canal, uso: livro } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(uso({ model: 'gateway/modelo', inputUnits: 1200, outputUnits: 300 }));
    canal.encerrar();
    await turno;

    expect(livro.record).toHaveBeenCalledWith('user-a', {
      feature: 'chat',
      paidBy: 'INSTANCE',
      groupId: null,
      model: 'gateway/modelo',
      units: { inputUnits: 1200, outputUnits: 300 },
    });
  });

  it('agente que não reporta `usage` vira custo NÃO MEDIDO, não custo zero', async () => {
    const { service, canal, uso: livro } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'oi'));
    canal.encerrar();
    await turno;

    // `model: null` é o que faz `AiUsageService.record` gravar
    // `pricingKnown: false` — um turno caro não pode entrar como grátis.
    expect(livro.record).toHaveBeenCalledWith('user-a', {
      feature: 'chat',
      paidBy: 'INSTANCE',
      groupId: null,
      model: null,
      units: {},
    });
  });

  it('SOMA os `usage` do turno por modelo, e contamina quando falta unidade', async () => {
    const { service, canal, uso: livro } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(uso({ model: 'm', inputUnits: 1000, outputUnits: 50 }));
    canal.emitir(uso({ model: 'm', inputUnits: 5000, outputUnits: 400 }));
    canal.emitir(uso({ model: 'caro', inputUnits: 900 }));
    canal.encerrar();
    await turno;

    expect(livro.record.mock.calls.map(([, entrada]) => entrada)).toEqual([
      {
        feature: 'chat',
        paidBy: 'INSTANCE',
        groupId: null,
        model: 'm',
        units: { inputUnits: 6000, outputUnits: 450 },
      },
      {
        feature: 'chat',
        paidBy: 'INSTANCE',
        groupId: null,
        model: 'caro',
        units: { inputUnits: 900, outputUnits: undefined },
      },
    ]);
  });

  it('cada busca na web do turno vira lançamento próprio, na cota da pessoa', async () => {
    const { service, canal, uso: livro } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    // Duas chamadas ao modelo no turno, cada uma com as buscas que fez lá dentro.
    canal.emitir(uso({ model: 'm', inputUnits: 1000, outputUnits: 50, webSearches: 2 }));
    canal.emitir(uso({ model: 'm', inputUnits: 500, outputUnits: 20, webSearches: 1 }));
    // Torto não conta: contagem é inteira e positiva.
    canal.emitir(uso({ model: 'm', inputUnits: 0, outputUnits: 0, webSearches: '9' }));
    canal.emitir(uso({ model: 'm', inputUnits: 0, outputUnits: 0, webSearches: 1.5 }));
    canal.emitir(uso({ model: 'm', inputUnits: 0, outputUnits: 0, webSearches: -2 }));
    canal.encerrar();
    await turno;

    const lancamentos = livro.record.mock.calls.map(([, entrada]) => entrada);
    expect(lancamentos).toContainEqual({
      feature: 'web_search',
      paidBy: 'INSTANCE',
      groupId: null,
      model: 'openrouter-web-search',
      units: { inputUnits: 3, outputUnits: 0 },
    });
    // O token do modelo continua à parte, como sempre foi.
    expect(lancamentos).toContainEqual(
      expect.objectContaining({
        feature: 'chat',
        model: 'm',
        units: { inputUnits: 1500, outputUnits: 70 },
      }),
    );
  });

  it('a busca lançada antes de sair (só `webSearches`) conta, e não vira linha de chat', async () => {
    const { service, canal, uso: livro } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    // O agente lança a busca antes de mandá-la (#384): sem unidade de token, só a busca.
    canal.emitir(uso({ model: 'openrouter-web-search', webSearches: 1 }));
    canal.emitir(uso({ model: 'm', inputUnits: 10, outputUnits: 1 }));
    canal.encerrar();
    await turno;

    const lancamentos = livro.record.mock.calls.map(([, entrada]) => entrada);
    expect(lancamentos).toContainEqual(
      expect.objectContaining({ feature: 'web_search', units: { inputUnits: 1, outputUnits: 0 } }),
    );
    expect(lancamentos.filter((l) => l.feature === 'chat')).toEqual([
      expect.objectContaining({ model: 'm' }),
    ]);
  });

  it('turno sem busca não ganha lançamento de busca', async () => {
    const { service, canal, uso: livro } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(uso({ model: 'm', inputUnits: 10, outputUnits: 1 }));
    canal.encerrar();
    await turno;

    expect(livro.record.mock.calls.map(([, e]) => e.feature)).toEqual(['chat']);
  });

  it('registra o custo mesmo quando o stream quebrou — o dinheiro já saiu', async () => {
    const { service, uso: livro } = montar({
      stream: {
        cancel: () => undefined,
        async *chunks() {
          yield enc(uso({ model: 'gateway/modelo', inputUnits: 900 }));
          throw new AgentStreamError('AGENT_STREAM_INTERRUPTED', 'Interrompida.');
        },
      },
    });

    await service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);

    expect(livro.record).toHaveBeenCalledWith('user-a', {
      feature: 'chat',
      paidBy: 'INSTANCE',
      groupId: null,
      model: 'gateway/modelo',
      units: { inputUnits: 900, outputUnits: undefined },
    });
  });
});

describe('ChatService — o que NÃO pode vazar', () => {
  it('não escreve o Bearer nem o que a pessoa disse em nenhum log', async () => {
    const linhas: string[] = [];
    for (const nivel of ['error', 'warn', 'log'] as const) {
      jest.spyOn(Logger.prototype, nivel).mockImplementation((m: unknown) => {
        linhas.push(String(m));
      });
    }

    const { service, conversas } = montar({
      stream: {
        cancel: () => undefined,
        async *chunks() {
          yield enc(fragmento('ai-1', 'sua glicemia está alta'));
          throw new AgentStreamError('AGENT_STREAM_INTERRUPTED', 'Interrompida.');
        },
      },
    });
    // Força também o caminho de erro de gravação, que é onde a tentação de logar
    // "o que eu estava tentando gravar" aparece.
    conversas.completeTurn.mockRejectedValueOnce(new Error('banco caiu'));

    await service.converse(
      USUARIO,
      turnoNovo('tomei 3 insulinas hoje'),
      'token-secreto-do-usuario',
      destinoDeTeste().destino,
    );

    const tudo = linhas.join('\n');
    expect(tudo).not.toContain('token-secreto-do-usuario');
    expect(tudo).not.toContain('tomei 3 insulinas');
    expect(tudo).not.toContain('glicemia');
  });
});

describe('ChatService — o que a tela precisa das tools depois de um F5', () => {
  const ferramenta = (id: string, conteudo: string, status: 'success' | 'error') =>
    quadro('updates', {
      ferramentas: {
        messages: [
          { type: 'tool', id: `t-${id}`, tool_call_id: id, name: 'x', content: conteudo, status },
        ],
      },
    });

  it('grava cada chamada com o id, e o desfecho de cada uma — sem o resultado', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(pedidoDeTool('ai-1', 'list_meals', 'get_streak'));
    canal.emitir(ferramenta('c0', '[{"food":"arroz","kcal":200}]', 'success'));
    canal.emitir(ferramenta('c1', 'Sequência indisponível agora.', 'error'));
    canal.emitir(fragmento('ai-2', 'Pronto.'));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta.toolCalls).toEqual([
      { id: 'c0', name: 'list_meals' },
      { id: 'c1', name: 'get_streak' },
    ]);
    expect(resposta.toolResults).toEqual([
      { id: 'c0', status: 'success' },
      { id: 'c1', status: 'error', errorText: 'Sequência indisponível agora.' },
    ]);
    // O resultado de sucesso carrega dado de saúde que já está no domínio: não vai.
    expect(JSON.stringify(resposta)).not.toContain('arroz');
  });

  it('grava o artefato já normalizado, e descarta o que passa do teto', async () => {
    const { service, canal, conversas } = montar();
    const metrica = { toolCallId: 'c0', kind: 'metric', label: 'kcal', value: 1832 };
    const enorme = {
      toolCallId: 'c1',
      kind: 'report',
      columns: ['a'],
      rows: Array.from({ length: 5000 }, (_, i) => [`linha ${i}`]),
    };

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(quadro('artifact', metrica));
    canal.emitir(quadro('artifact', enorme));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].artifacts).toEqual({ c0: metrica });
  });
});

describe('ChatService — tempo do turno e resposta parada', () => {
  const usageFrame = (dados: Record<string, unknown>) => quadro('usage', dados);

  it('grava quanto o turno demorou e o consumo somado, para voltarem depois de um F5', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(usageFrame({ model: 'm', inputUnits: 1000, outputUnits: 50 }));
    canal.emitir(usageFrame({ model: 'outro', inputUnits: 200, outputUnits: 30 }));
    canal.emitir(fragmento('ai-1', 'Oi!'));
    canal.emitir(quadro('done', { status: 'completed', durationMs: 4180, ttftMs: 950 }));
    canal.encerrar();
    await turno;

    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta).toMatchObject({
      status: 'completed',
      durationMs: 4180,
      ttftMs: 950,
      usage: { inputUnits: 1200, outputUnits: 80 },
    });
  });

  it('consumo com unidade faltando não é gravado — total parcial pareceria medido', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(usageFrame({ model: 'm', inputUnits: 1000, outputUnits: 50 }));
    canal.emitir(usageFrame({ model: 'caro', inputUnits: 900 }));
    canal.emitir(fim('completed'));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2]).not.toHaveProperty('usage');
  });

  it('medida que não é inteiro não negativo é descartada, e não gravada', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(quadro('done', { status: 'completed', durationMs: -3, ttftMs: '950' }));
    canal.encerrar();
    await turno;

    const resposta = conversas.completeTurn.mock.calls[0][2];
    expect(resposta).not.toHaveProperty('durationMs');
    expect(resposta).not.toHaveProperty('ttftMs');
  });

  it('a pessoa parou a resposta: grava `stopped` com o que já tinha chegado, e não `error`', async () => {
    const { service, canal, conversas } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você comeu '));
    await respirar();
    service.stop(USUARIO.id, CONVERSA);
    await turno;

    const [, , resposta] = conversas.completeTurn.mock.calls[0];
    expect(resposta.status).toBe('stopped');
    expect(resposta.texto).toBe('Você comeu ');
  });

  it('parar depois do fim não transforma a resposta completa em parada', async () => {
    const { service, canal, conversas } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Oi!'));
    canal.emitir(fim('completed'));
    await respirar();
    service.stop(USUARIO.id, CONVERSA);
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].status).toBe('completed');
  });

  it('erro do provedor que chegou antes do pedido de parar continua `error`, e não vira parada', async () => {
    const { service, canal, conversas } = montar();
    const saida = destinoDeTeste();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', saida.destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você '));
    canal.emitir(quadro('error', { code: 'AI_PROVIDER_TIMEOUT', message: 'demorou' }));
    canal.emitir(fim('error'));
    await respirar();
    service.stop(USUARIO.id, CONVERSA);
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].status).toBe('error');
  });

  it('o stream quebrar sem pedido de parar continua sendo `error`', async () => {
    const { service, canal, conversas } = montar();

    const turno = service.converse(USUARIO, turnoNovo('oi'), 'tok', destinoDeTeste().destino);
    await respirar();
    canal.emitir(fragmento('ai-1', 'Você '));
    canal.encerrar();
    await turno;

    expect(conversas.completeTurn.mock.calls[0][2].status).toBe('error');
  });
});
