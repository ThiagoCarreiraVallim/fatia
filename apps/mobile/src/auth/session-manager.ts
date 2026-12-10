import { NetworkError, networkErrorKind } from '@fatia/api-client';
import { OidcError, refreshTokens, type OidcEndpoints, type TokenResponse } from './oidc';
import type { SessionEndReason } from './session-end';
import type { StoredSession, TokenStore } from './token-store';

/**
 * Renova o token com uma folga: um access token que vence em 20 segundos
 * atravessa a requisição e chega expirado do outro lado. A folga transforma isso
 * numa renovação em vez de um 401.
 */
const EXPIRY_SKEW_MS = 60_000;

export interface SessionManagerDeps {
  store: TokenStore;
  endpoints: () => Promise<OidcEndpoints>;
  clientId: string;
  resource: string;
  /**
   * Chamado quando a sessão morre de vez e só um login novo resolve: `invalid_grant`, 401
   * com o token recém-renovado, ou cofre sem refresh token. O cofre já está limpo; quem
   * recebe limpa o resto do aparelho **sem revogar** — o token já não vale (#557).
   */
  onSessionEnded: (reason: SessionEndReason) => void;
  /**
   * Tokens recém-emitidos pelo Logto (refresh). O ID token guardado no cofre
   * não passa por aqui: depois de uma troca de e-mail ele traz o e-mail velho
   * (ADR 050).
   */
  onTokens?: (session: StoredSession) => void;
  now?: () => number;
  refresh?: typeof refreshTokens;
}

export function toStoredSession(res: TokenResponse, now: number): StoredSession {
  return {
    accessToken: res.access_token,
    refreshToken: res.refresh_token ?? null,
    idToken: res.id_token ?? null,
    expiresAt: now + res.expires_in * 1000,
  };
}

/**
 * Dona do ciclo de vida do token: lê do cofre, decide se ainda vale, renova
 * quando não vale mais.
 *
 * O ponto delicado é concorrência. A tela de progresso dispara cinco queries de
 * uma vez; se todas encontrarem o token vencido, todas pedem refresh. Com
 * rotação de refresh token — que o Logto faz — a primeira resposta invalida o
 * token que as outras quatro estão usando, e elas voltam `invalid_grant`. O
 * resultado é o usuário ser deslogado no meio da tela por ter aberto uma tela
 * com muitos gráficos.
 *
 * Por isso existe `inFlight`: a primeira chamada renova, as demais aguardam a
 * mesma promessa. O PWA tem a mesma classe de problema — foi o motivo de a #128
 * buscar todas as metas numa query só em vez de três em paralelo.
 */
export class SessionManager {
  private cached: StoredSession | null = null;
  private inFlight: Promise<string | null> | null = null;
  /**
   * Muda a cada `clear`. A renovação que saiu antes de sair da conta volta
   * depois dele e não pode regravar a sessão (#515).
   */
  private generation = 0;
  /**
   * Operações no cofre, uma de cada vez e na ordem pedida. O `write` grava chave por chave
   * (#557); um `clear` disparado no meio dele (o "Sair" durante a renovação) apagava as
   * chaves e a gravação regravava o resto depois, deixando sessão para a próxima abertura.
   */
  private storeQueue: Promise<void> = Promise.resolve();
  private readonly now: () => number;
  private readonly refresh: typeof refreshTokens;

  constructor(private readonly deps: SessionManagerDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.refresh = deps.refresh ?? refreshTokens;
  }

  /** Carrega o que estiver no cofre. Chamado na abertura do app. */
  async restore(): Promise<StoredSession | null> {
    this.cached = await this.deps.store.read();
    return this.cached;
  }

  async adopt(session: StoredSession): Promise<void> {
    this.cached = session;
    await this.inStoreQueue(() => this.deps.store.write(session));
  }

  async clear(): Promise<void> {
    this.generation += 1;
    this.cached = null;
    this.inFlight = null;
    await this.inStoreQueue(() => this.deps.store.clear());
  }

  private inStoreQueue(op: () => Promise<void>): Promise<void> {
    const run = this.storeQueue.then(op);
    this.storeQueue = run.catch(() => undefined);
    return run;
  }

  get current(): StoredSession | null {
    return this.cached;
  }

  private isFresh(session: StoredSession): boolean {
    return session.expiresAt - EXPIRY_SKEW_MS > this.now();
  }

  /**
   * Devolve um access token válido, ou `null` se não há sessão.
   *
   * Renovação que falha de forma passageira (sem rede, Logto reiniciando, tempo esgotado)
   * **lança `NetworkError`**: a sessão continua no cofre e o pedido falha como erro de rede.
   * Antes devolvia o token vencido "para a sessão sobreviver", a API respondia 401 e o 401
   * deslogava (#557).
   */
  async getAccessToken(): Promise<string | null> {
    if (!this.cached) this.cached = await this.deps.store.read();
    const session = this.cached;
    if (!session) return null;
    if (this.isFresh(session)) return session.accessToken;
    if (!session.refreshToken) {
      await this.endSession('no-refresh-token');
      return null;
    }
    return this.refreshOnce(session.refreshToken);
  }

  /**
   * Renova agora, mesmo com o access token válido: depois de trocar o e-mail o
   * app precisa de um ID token com o e-mail novo, e um 401 da API pede token novo.
   */
  async forceRefresh(): Promise<string | null> {
    if (!this.cached) this.cached = await this.deps.store.read();
    const refreshToken = this.cached?.refreshToken;
    if (!refreshToken) return null;
    return this.refreshOnce(refreshToken);
  }

  /**
   * A API recusou o token (401). Não é "a sessão acabou" (#557):
   *
   * - `attempt` 2 é o pedido refeito com o token recém-renovado levando 401 de novo — aí sim
   *   encerra, sem laço;
   * - se outra chamada já trocou o token, só refaz;
   * - senão renova (uma renovação só para todos os 401 simultâneos) e manda refazer.
   *
   * `invalid_grant` na renovação encerra; falha passageira lança `NetworkError`.
   */
  async recoverFromUnauthorized(input: {
    rejectedToken: string | null;
    attempt: number;
  }): Promise<'retry' | 'ended'> {
    if (!this.cached) this.cached = await this.deps.store.read();
    const session = this.cached;
    if (!session) return 'ended';
    if (input.attempt > 1) {
      await this.endSession('repeated-401');
      return 'ended';
    }
    // Sem refresh token não há como renovar, e o `apiFetch` não refaz um "ended": se a sessão
    // não acabar aqui, cada tela mostra "Sessão expirada" sem levar ao login.
    if (!session.refreshToken) {
      await this.endSession('no-refresh-token');
      return 'ended';
    }
    if (this.inFlight) return (await this.inFlight) ? 'retry' : 'ended';
    if (input.rejectedToken && session.accessToken !== input.rejectedToken) return 'retry';
    return (await this.forceRefresh()) ? 'retry' : 'ended';
  }

  /** A primeira chamada renova; as demais aguardam a mesma promessa (rotação do Logto). */
  private refreshOnce(refreshToken: string): Promise<string | null> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.doRefresh(refreshToken).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async doRefresh(refreshToken: string): Promise<string | null> {
    const generation = this.generation;
    try {
      const { tokenEndpoint } = await this.deps.endpoints();
      const res = await this.refresh(tokenEndpoint, {
        clientId: this.deps.clientId,
        refreshToken,
        resource: this.deps.resource,
      });
      if (generation !== this.generation) return null;
      const session = toStoredSession(res, this.now());
      // O Logto faz rotação: se a resposta vier sem refresh token novo, o antigo
      // continua valendo e precisa ser preservado — descartá-lo aqui derrubaria
      // a sessão na renovação seguinte.
      if (!session.refreshToken) session.refreshToken = refreshToken;
      await this.adopt(session);
      // "Sair" durante a gravação: o `clear` já apagou o que foi gravado (fila do cofre).
      if (generation !== this.generation) return null;
      this.deps.onTokens?.(session);
      return session.accessToken;
    } catch (err) {
      if (generation !== this.generation) return null;
      if (err instanceof OidcError && err.requiresReauthentication) {
        await this.endSession('invalid_grant');
        return null;
      }
      // Passageira: o cofre fica como está, e o pedido falha como erro de rede. Nem token
      // vencido (a API responderia 401), nem pedido sem token.
      if (err instanceof NetworkError) throw err;
      throw new NetworkError(networkErrorKind(err) ?? 'server-down', { cause: err });
    }
  }

  private async endSession(reason: SessionEndReason): Promise<void> {
    await this.clear();
    this.deps.onSessionEnded(reason);
  }
}
