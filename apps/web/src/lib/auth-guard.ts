/**
 * As travas das rotas de login da web (#541, ADR 051): mesma origem (CSRF) e
 * limite por IP. O limite importa porque, com o fluxo no servidor, o Logto vê
 * só o IP da web: o teto por IP dele deixa de separar uma pessoa da outra. O
 * bloqueio por conta (tentativas de senha) continua sendo do Logto.
 */

/** Só um POST com `Origin` igual ao endereço público da web, em JSON. */
export function sameOriginJson(req: Request, webOrigin: string): 'ok' | 'origin' | 'type' {
  const origin = req.headers.get('origin');
  let expected: string;
  try {
    expected = new URL(webOrigin).origin;
  } catch {
    return 'origin';
  }
  if (!origin || origin !== expected) return 'origin';
  const type = (req.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  // Um <form> de outro site não consegue mandar JSON sem o preflight do CORS.
  if (type !== 'application/json') return 'type';
  return 'ok';
}

/** O IP de quem chamou: o Traefik acrescenta o dele no fim do `X-Forwarded-For`. */
export function requestIp(req: Request): string {
  const ip = (req.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .pop();
  return ip && ip.length <= 64 ? ip : 'unknown';
}

const WINDOWS = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 10_000;

/**
 * Janela fixa em memória, por processo. A web roda num contêiner só; com mais
 * de um, cada um conta à parte (o teto real vira N vezes este), o que ainda
 * barra a força bruta de um IP.
 */
export function allowRequest(key: string, limit: number, windowMs: number, now = Date.now()) {
  if (WINDOWS.size > MAX_KEYS) {
    for (const [k, w] of WINDOWS) if (w.resetAt <= now) WINDOWS.delete(k);
    if (WINDOWS.size > MAX_KEYS) WINDOWS.clear();
  }
  const current = WINDOWS.get(key);
  if (!current || current.resetAt <= now) {
    WINDOWS.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

export function resetRateLimitsForTests() {
  WINDOWS.clear();
}
