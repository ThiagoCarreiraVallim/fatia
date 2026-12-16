/**
 * As travas das rotas de login da web (#541, ADR 051): mesma origem (CSRF) e
 * limite por IP. O limite importa porque, com o fluxo no servidor, o Logto vê
 * só o IP da web: o teto por IP dele deixa de separar uma pessoa da outra. O
 * bloqueio por conta (tentativas de senha) continua sendo do Logto.
 */

import { forwardedClientIp } from '@fatia/design';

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

/**
 * A chave de limite de quem chamou: o IP que o `forwardedClientIp` tira do `X-Forwarded-For`
 * (o Traefik acrescenta no fim quem conectou nele) e, quando esse salto é um nó da Cloudflare,
 * do `CF-Connecting-IP` (revisão do #582). IPv6 conta por /64 — quem tem um /64 tem 2^64
 * endereços, e contar por endereço deixaria o teto sem efeito (revisão do #547).
 */
export function requestIp(req: Request): string {
  const ip = forwardedClientIp(
    req.headers.get('x-forwarded-for'),
    req.headers.get('cf-connecting-ip'),
  );
  return ip ? rateLimitKeyOfIp(ip) : 'unknown';
}

/** IPv4 como está; IPv6 pelo prefixo /64; IPv4 mapeado em IPv6 vira o IPv4. */
export function rateLimitKeyOfIp(ip: string): string {
  if (!ip.includes(':')) return ip;
  const addr = ip
    .replace(/^\[|\]$/g, '')
    .split('%')[0]!
    .toLowerCase();
  const mapped = /^(?:0{0,4}:){0,5}(?:0{0,4}:)?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(addr);
  if (mapped) return mapped[1]!;
  const [head = '', tail] = addr.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups =
    tail === undefined
      ? left
      : [
          ...left,
          ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'),
          ...right,
        ];
  if (groups.length < 4 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return addr;
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

const WINDOWS = new Map<string, { count: number; limit: number; resetAt: number }>();
const MAX_KEYS = 10_000;

/**
 * Janela fixa em memória, por processo. A web roda num contêiner só; com mais
 * de um, cada um conta à parte (o teto real vira N vezes este), o que ainda
 * barra a força bruta de um IP.
 *
 * Cheio de chaves, joga fora primeiro as vencidas e depois as mais antigas que
 * ainda estão dentro do teto — nunca as bloqueadas: zerar tudo deixaria quem
 * cria chaves de sobra destravar os bloqueios (revisão do #547). Se só sobrarem
 * bloqueadas, a chave nova é recusada.
 */
export function allowRequest(key: string, limit: number, windowMs: number, now = Date.now()) {
  const current = WINDOWS.get(key);
  if (current && current.resetAt > now) {
    current.count += 1;
    return current.count <= current.limit;
  }
  if (WINDOWS.size >= MAX_KEYS) evict(now);
  if (WINDOWS.size >= MAX_KEYS) return false;
  WINDOWS.set(key, { count: 1, limit, resetAt: now + windowMs });
  return true;
}

function evict(now: number) {
  for (const [k, w] of WINDOWS) if (w.resetAt <= now) WINDOWS.delete(k);
  const target = Math.floor(MAX_KEYS * 0.9);
  for (const [k, w] of WINDOWS) {
    if (WINDOWS.size <= target) break;
    if (w.count <= w.limit) WINDOWS.delete(k);
  }
}

export function resetRateLimitsForTests() {
  WINDOWS.clear();
}
