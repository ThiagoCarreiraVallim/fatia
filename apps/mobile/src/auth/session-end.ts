/**
 * Como a sessão do app acaba (#557).
 *
 * - `user`: a pessoa tocou em "Sair" (ou apagou a conta). Único caso que revoga o refresh
 *   token no Logto e fecha a sessão do navegador do login social.
 * - `invalid_grant`: o Logto recusou o refresh token (venceu, foi revogado, senha trocada).
 * - `repeated-401`: a API recusou também o token recém-renovado.
 * - `no-refresh-token`: o cofre tem um access token vencido e nada para renová-lo.
 *
 * Nos três fins forçados o token já não vale: revogar não tem o que revogar, e revogar por
 * engano era justamente o que transformava qualquer 401 em logout de vez. A limpeza do
 * aparelho (compra da loja, aviso do treino) continua nos dois: `invalid_grant` pode ser a
 * senha trocada em outro aparelho, com este em outras mãos, e quem volta a entrar refaz tudo.
 */
export type SessionEndReason = 'user' | 'invalid_grant' | 'repeated-401' | 'no-refresh-token';

export interface SessionEndDeps {
  /** Compra da loja, aviso do treino, como a sessão foi aberta. O cofre já foi limpo. */
  clearDeviceState(): Promise<void>;
  /** Revoga o refresh token e fecha a sessão do navegador. Só no sair manual. */
  revoke(): Promise<void>;
  /** Registro do motivo, para confirmar em campo. */
  record(reason: SessionEndReason): void;
}

export async function finishSessionEnd(
  reason: SessionEndReason,
  deps: SessionEndDeps,
): Promise<void> {
  deps.record(reason);
  await deps.clearDeviceState();
  if (reason !== 'user') return;
  try {
    await deps.revoke();
  } catch {
    // Sessão local já está limpa; falhar aqui não muda o estado do app.
  }
}

export const SESSION_END_LOG_LIMIT = 10;
export const SESSION_END_LOG_KEY = 'fatia.sessionEnds';

/**
 * Soma um fim de sessão ao registro guardado (JSON), mantendo os últimos. Só motivo e hora:
 * nada de e-mail, id ou token.
 */
export function appendSessionEnd(
  previous: string | null,
  reason: SessionEndReason,
  at: Date,
): string {
  let entries: Array<{ reason: string; at: string }> = [];
  try {
    const parsed: unknown = previous ? JSON.parse(previous) : [];
    if (Array.isArray(parsed)) entries = parsed as typeof entries;
  } catch {
    // Registro corrompido: começa de novo.
  }
  entries.push({ reason, at: at.toISOString() });
  return JSON.stringify(entries.slice(-SESSION_END_LOG_LIMIT));
}
