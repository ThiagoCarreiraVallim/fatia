/**
 * Aviso de desenvolvimento com o detalhe cru de um erro (#493).
 *
 * Deduplica por mensagem numa janela curta: com a API fora do ar, cada tela que consulta falha
 * ao mesmo tempo, e sem isto o LogBox do Expo enche com o mesmo aviso dezenas de vezes.
 */
export function createDevLogger(opts: {
  warn: (message: string, detail: unknown) => void;
  now?: () => number;
  windowMs?: number;
}): (message: string, detail: unknown) => void {
  const now = opts.now ?? Date.now;
  const windowMs = opts.windowMs ?? 5_000;
  const last = new Map<string, number>();
  return (message, detail) => {
    const t = now();
    const previous = last.get(message);
    if (previous !== undefined && t - previous <= windowMs) return;
    last.set(message, t);
    // A janela é curta e as mensagens se repetem: o mapa não cresce sem limite na prática, mas
    // limpar o que já venceu custa pouco.
    if (last.size > 100) {
      for (const [key, at] of last) if (t - at > windowMs) last.delete(key);
    }
    opts.warn(message, detail);
  };
}
