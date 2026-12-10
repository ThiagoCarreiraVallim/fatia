import {
  EMPTY_CHAT_THREAD,
  PHOTO_ONLY_QUESTION,
  withQuote,
  ApiError,
  appendUserMessage,
  erroDoChat,
  applyChatFrame,
  getConversation,
  joinChatRun,
  sendChatFeedback,
  stopChatRun,
  streamChat,
  threadFromHistory,
  type ChatAgentHeader,
  type ChatHistoryPhoto,
  type ChatPhoto,
  type ChatResumeValue,
  type ChatReviewReason,
  type ChatStreamFrame,
  type ChatThreadState,
} from '@fatia/api-client';

/**
 * A conversa aberta no app, fora do React (Fase 9e).
 *
 * Mora no layout do app, acima das abas, e não na tela da conversa: trocar de
 * aba não pode cortar a resposta (ADR 035). O estado da tela sai daqui por
 * `subscribe`/`getSnapshot` (`useSyncExternalStore`), e o que chega do servidor
 * passa por `applyChatFrame`, a mesma função testada no api-client.
 *
 * Classe sem React Native de propósito: é a parte que precisa de teste, e o
 * harness do app só roda lógica pura.
 */

export interface ChatSessionSnapshot {
  conversationId: string | null;
  /** O nome da conversa, para o topo. `null` na nova, que ganha nome depois da 1ª resposta. */
  title: string | null;
  thread: ChatThreadState;
  /** O agente da conversa (cabeçalho). `null` é o assistente da Fatia. */
  agent: ChatAgentHeader | null;
  /** A conversa ainda não existe no servidor: a escolha do agente vale. */
  isNew: boolean;
  loading: boolean;
  loadError: unknown;
  /**
   * O que a pessoa escreveu enquanto a resposta corria. Sai uma por vez, quando
   * a conversa fica livre — e nunca com uma pausa aberta, que a mensagem nova
   * abandonaria (ADR 022). Trocar de conversa descarta; parar a resposta não.
   */
  queue: QueuedChatMessage[];
  /**
   * A última resposta falhou (403, 402, cota, rede): a fila **para** e nada sai sozinho. Cada
   * item espera a pessoa: "Enviar" (`sendQueued`) ou "Descartar" (`dequeue`).
   */
  queuePaused: boolean;
  /**
   * O trecho de uma resposta que a pessoa escolheu citar. Vai na frente da
   * próxima mensagem como bloco `> ` (`withQuote`) — no texto, para chegar ao
   * modelo e voltar com a conversa — e sai com ela.
   */
  quote: string | null;
}

export interface ChatSendInput {
  text: string;
  photos?: LocalChatPhoto[];
  /** Só na conversa nova: `undefined` é o padrão, `null` o assistente da Fatia. */
  agentGroupId?: string | null;
}

export interface QueuedChatMessage {
  id: string;
  text: string;
}

type Listener = () => void;

/** A foto escolhida no aparelho: o arquivo para subir, e o base64 para o caminho antigo. */
export interface LocalChatPhoto {
  uri: string;
  /** JPEG em base64, sem o prefixo `data:`. */
  data: string;
}

/** Sobe a foto ao bucket (ADR 046). É do app: o corpo sai do arquivo do seletor. */
export type ChatPhotoUploader = (photo: LocalChatPhoto) => Promise<ChatHistoryPhoto>;

const VAZIO: ChatSessionSnapshot = {
  conversationId: null,
  title: null,
  thread: EMPTY_CHAT_THREAD,
  agent: null,
  isNew: true,
  loading: false,
  loadError: null,
  queue: [],
  queuePaused: false,
  quote: null,
};

export class ChatSession {
  private snapshot: ChatSessionSnapshot = VAZIO;
  private readonly listeners = new Set<Listener>();
  private controller: AbortController | null = null;
  /** Ao fim de cada turno: a lista, a cota e as memórias mudam juntas. */
  private onTurnEnd: (() => void) | null = null;
  /**
   * Muda a cada envio, parada e troca de conversa: o envio que esperava a foto subir confere
   * se ainda é o turno da vez antes de abrir o stream.
   */
  private turn = 0;
  /** O texto da última mensagem enviada, já com a citação: o que "Tentar de novo" reenvia. */
  private lastText: string | null = null;
  /**
   * O último turno respondeu a uma pausa. "Tentar de novo" depois dele não pode reenviar a
   * pergunta: isso abandonava a pausa que o servidor ainda tinha (o cartão "sumia") e começava o
   * pedido do zero (#545). O certo é ler a conversa como ela ficou lá.
   */
  private lastTurnWasResume = false;

  constructor(
    private readonly newId: () => string,
    private readonly uploadPhoto: ChatPhotoUploader | null = null,
  ) {}

  setTurnEndListener(listener: (() => void) | null): void {
    this.onTurnEnd = listener;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): ChatSessionSnapshot => this.snapshot;

  private set(parcial: Partial<ChatSessionSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...parcial };
    for (const l of this.listeners) l();
  }

  private setThread(update: (t: ChatThreadState) => ChatThreadState): void {
    this.set({ thread: update(this.snapshot.thread) });
  }

  /**
   * Abre uma conversa. A mesma que já está aberta não recarrega — é o que deixa
   * a resposta seguir chegando quando a pessoa volta à tela. Outra conversa
   * desliga a assinatura da anterior (no servidor ela continua, ADR 035).
   */
  async open(conversationId: string): Promise<void> {
    if (this.snapshot.conversationId === conversationId) return;
    this.detach();
    this.turn++;
    this.lastText = null;
    this.set({ ...VAZIO, conversationId, loading: true });
    try {
      const conversa = await getConversation(conversationId);
      if (this.snapshot.conversationId !== conversationId) return;
      this.set({
        thread: threadFromHistory(conversa.messages),
        title: conversa.title ?? null,
        agent: conversa.agent ?? null,
        isNew: false,
        loading: false,
      });
      if (conversa.running) void this.follow(joinChatRun(conversationId, this.signal()));
    } catch (erro) {
      if (this.snapshot.conversationId !== conversationId) return;
      // Conversa que ainda não existe no servidor é a nova, e não erro.
      if (erro instanceof ApiError && erro.isNotFound) this.set({ loading: false, isNew: true });
      else this.set({ loading: false, loadError: erro });
    }
  }

  /** Uma conversa nova, com id gerado aqui: é com ele que ela nasce no servidor. */
  startNew(): string {
    this.detach();
    const id = this.newId();
    this.turn++;
    this.lastText = null;
    this.set({ ...VAZIO, conversationId: id });
    return id;
  }

  /** Recarrega do servidor a conversa aberta (puxar para atualizar, erro de carga). */
  async reload(): Promise<void> {
    const id = this.snapshot.conversationId;
    if (!id) return;
    this.set({ conversationId: null });
    await this.open(id);
  }

  /** Cita um trecho na próxima mensagem; `null` desiste da citação. */
  setQuote(text: string | null): void {
    this.set({ quote: text?.trim() || null });
  }

  /** A citação pendente, se houver, entra na frente do texto e sai do campo. */
  private takeQuote(text: string): string {
    const { quote } = this.snapshot;
    if (!quote) return text;
    this.set({ quote: null });
    return withQuote(quote, text);
  }

  async send(input: ChatSendInput): Promise<void> {
    if (!this.snapshot.conversationId || this.snapshot.thread.running) return;
    const texto = input.text.trim() ? this.takeQuote(input.text) : input.text;
    return this.dispatch({ ...input, text: texto });
  }

  private async dispatch(input: ChatSendInput): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    if (!conversationId || this.snapshot.thread.running) return;
    const fotos = input.photos ?? [];
    const texto = input.text.trim() || (fotos.length ? PHOTO_ONLY_QUESTION : '');
    if (!texto) return;
    const turno = ++this.turn;
    this.lastText = texto;
    this.lastTurnWasResume = false;
    // Mandar é decidir: a fila parada pelo erro volta a andar depois desta resposta.
    if (this.snapshot.queuePaused) this.set({ queuePaused: false });
    this.setThread((t) =>
      appendUserMessage(t, {
        id: `local-${this.newId()}`,
        text: texto,
        ...(fotos.length ? { images: fotos.map((f) => f.uri) } : {}),
      }),
    );
    let enviadas: { photoIds: string[]; photos: ChatPhoto[] };
    try {
      enviadas = await this.prepararFotos(fotos);
    } catch (erro) {
      // O corpo da recusa, se houver; o texto do servidor nunca vai à tela.
      const recusa = erroDoChat(erro instanceof ApiError ? erro.body : null);
      if (this.turn === turno && this.snapshot.conversationId === conversationId) {
        this.setThread((t) => ({ ...t, running: false, error: recusa }));
      }
      return;
    }
    // A foto levou tempo para subir: a pessoa pode ter parado ou trocado de conversa.
    if (this.turn !== turno || this.snapshot.conversationId !== conversationId) return;
    const novo = this.snapshot.isNew;
    this.set({ isNew: false });
    await this.follow(
      streamChat(
        {
          conversationId,
          message: texto,
          ...(enviadas.photoIds.length ? { photoIds: enviadas.photoIds } : {}),
          ...(enviadas.photos.length ? { photos: enviadas.photos } : {}),
          ...(novo && input.agentGroupId !== undefined ? { agentGroupId: input.agentGroupId } : {}),
        },
        this.signal(),
      ),
    );
  }

  /**
   * Sobe as fotos ao bucket (ADR 046). Instância sem bucket responde 503 ao
   * pedido de envio: aí a foto vai em base64 no turno e não fica guardada (ADR
   * 020). Qualquer outra falha para o envio, em vez de a foto sair por um
   * caminho que a pessoa não escolheu.
   */
  private async prepararFotos(
    fotos: LocalChatPhoto[],
  ): Promise<{ photoIds: string[]; photos: ChatPhoto[] }> {
    const photoIds: string[] = [];
    const photos: ChatPhoto[] = [];
    for (const foto of fotos) {
      const avulsa = { mediaType: 'image/jpeg' as const, data: foto.data };
      if (!this.uploadPhoto) {
        photos.push(avulsa);
        continue;
      }
      try {
        photoIds.push((await this.uploadPhoto(foto)).id);
      } catch (erro) {
        if (erro instanceof ApiError && erro.status === 503) photos.push(avulsa);
        else throw erro;
      }
    }
    return { photoIds, photos };
  }

  /** Guarda a mensagem para depois da resposta que está correndo. */
  enqueue(text: string): void {
    const limpo = text.trim();
    if (!limpo || !this.snapshot.conversationId) return;
    this.set({
      queue: [...this.snapshot.queue, { id: this.newId(), text: this.takeQuote(limpo) }],
    });
  }

  dequeue(id: string): void {
    const queue = this.snapshot.queue.filter((item) => item.id !== id);
    this.set({ queue, queuePaused: this.snapshot.queuePaused && queue.length > 0 });
  }

  /** "Enviar" de um item da fila parada: manda este, e só ele. */
  async sendQueued(id: string): Promise<void> {
    const item = this.snapshot.queue.find((q) => q.id === id);
    if (!item || this.snapshot.thread.running) return;
    this.set({ queue: this.snapshot.queue.filter((q) => q.id !== id) });
    return this.dispatch({ text: item.text });
  }

  /** "Tentar de novo": reenvia a mensagem que falhou, como foi (a citação já vai nela). */
  async retry(): Promise<void> {
    if (this.snapshot.thread.running) return;
    if (this.lastTurnWasResume) return this.refresh();
    // Sem envio nesta sessão (o erro veio de uma resposta acompanhada ao reabrir): a última fala.
    const ultima = [...this.snapshot.thread.messages].reverse().find((m) => m.role === 'user');
    const texto = this.lastText ?? (ultima?.role === 'user' ? ultima.text : null);
    if (!texto) return;
    return this.dispatch({ text: texto });
  }

  /**
   * A próxima da fila, se a conversa está livre: sem resposta e sem pausa. Depois de um erro,
   * não: a fila para e espera a pessoa (`queuePaused`).
   */
  private drain(): void {
    const { thread, queue } = this.snapshot;
    if (thread.running || thread.interrupt || queue.length === 0) return;
    if (thread.error) {
      this.set({ queuePaused: true });
      return;
    }
    const [proxima, ...resto] = queue;
    this.set({ queue: resto });
    // `dispatch`, e não `send`: a citação do item já foi junto com ele, e a que
    // estiver no campo agora é para a próxima mensagem que a pessoa escrever.
    void this.dispatch({ text: proxima.text });
  }

  /** A resposta a uma pausa: o `id` dela prova a qual pausa a resposta responde. */
  async resume(value: ChatResumeValue): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    const pausa = this.snapshot.thread.interrupt;
    if (!conversationId || !pausa || this.snapshot.thread.running) return;
    this.lastTurnWasResume = true;
    this.setThread((t) => ({ ...t, interrupt: null, running: true, error: null }));
    await this.follow(
      streamChat({ conversationId, resume: { interruptId: pausa.id, value } }, this.signal()),
    );
  }

  /**
   * A conversa como o servidor a tem, sem perder a fila nem a citação. Depois de uma resposta à
   * pausa que falhou no caminho, é lá que está o que aconteceu: a pausa de novo (o turno nem
   * chegou), o cartão seguinte, ou a resposta pronta.
   */
  private async refresh(): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    if (!conversationId) return;
    const turno = ++this.turn;
    this.lastTurnWasResume = false;
    this.setThread((t) => ({ ...t, error: null }));
    try {
      const conversa = await getConversation(conversationId);
      if (this.turn !== turno || this.snapshot.conversationId !== conversationId) return;
      this.set({ thread: threadFromHistory(conversa.messages) });
      if (conversa.running) void this.follow(joinChatRun(conversationId, this.signal()));
    } catch (erro) {
      if (this.turn !== turno || this.snapshot.conversationId !== conversationId) return;
      this.lastTurnWasResume = true;
      const falha = erroDoChat(erro instanceof ApiError ? erro.body : null);
      this.setThread((t) => ({ ...t, error: falha }));
    }
  }

  /** Parar é no servidor; a conexão daqui fecha junto. */
  async stop(): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    if (!conversationId || !this.snapshot.thread.running) return;
    this.turn++;
    this.detach();
    this.setThread((t) => applyChatFrame(t, { event: 'done', data: { status: 'stopped' } }));
    try {
      await stopChatRun(conversationId);
    } catch {
      // Sem rede: o servidor termina a resposta, e ela aparece ao reabrir.
    }
    // Parar não descarta a fila: a próxima sai depois do servidor saber da
    // parada, senão o turno novo esbarraria na resposta que ainda corre lá.
    if (this.snapshot.conversationId === conversationId) this.drain();
  }

  /**
   * O app voltou do segundo plano. O sistema pode ter congelado a conexão sem
   * avisar ninguém; se uma resposta estava chegando, troca a conexão por uma
   * nova a partir do último evento recebido.
   */
  reconnect(): void {
    const conversationId = this.snapshot.conversationId;
    if (!conversationId || !this.snapshot.thread.running) return;
    this.detach();
    void this.follow(
      joinChatRun(conversationId, { ...this.signal(), after: this.snapshot.thread.lastSeq }),
    );
  }

  /** O 👍/👎 vai para a linha do banco da resposta. */
  async vote(rowId: string, review: 'like' | 'dislike'): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    if (!conversationId) return;
    this.setThread((t) => ({
      ...t,
      messages: t.messages.map((m) =>
        m.role === 'assistant' && m.rowId === rowId ? { ...m, review } : m,
      ),
    }));
    await sendChatFeedback(conversationId, rowId, { review });
  }

  /**
   * O "por quê" de um 👎, depois do voto e opcional (como o `motivo-do-voto.tsx` do PWA): a
   * lista fechada soma, o texto livre vai à parte.
   */
  async explainVote(rowId: string, reasons: ChatReviewReason[], note?: string): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    if (!conversationId) return;
    await sendChatFeedback(conversationId, rowId, {
      review: 'dislike',
      reasons,
      ...(note?.trim() ? { note: note.trim() } : {}),
    });
  }

  private signal(): { signal: AbortSignal } {
    this.controller = new AbortController();
    return { signal: this.controller.signal };
  }

  private detach(): void {
    this.controller?.abort();
    this.controller = null;
  }

  private async follow(frames: AsyncGenerator<ChatStreamFrame>): Promise<void> {
    const conversationId = this.snapshot.conversationId;
    const controller = this.controller;
    let recebeu = false;
    try {
      for await (const frame of frames) {
        // Trocou de conversa (ou reconectou) no meio: este fio não é mais o dela.
        if (this.snapshot.conversationId !== conversationId || this.controller !== controller) {
          return;
        }
        recebeu = true;
        this.setThread((t) => applyChatFrame(t, frame));
      }
    } finally {
      if (this.controller === controller) {
        this.controller = null;
        // O fio acabou sem `done` (reconexão que achou o turno já encerrado):
        // a tela não pode ficar "respondendo" para sempre.
        if (this.snapshot.thread.running && this.snapshot.conversationId === conversationId) {
          if (!recebeu) void this.reload();
          else this.setThread((t) => ({ ...t, running: false }));
        }
        this.onTurnEnd?.();
        if (this.snapshot.conversationId === conversationId) this.drain();
      }
    }
  }
}
