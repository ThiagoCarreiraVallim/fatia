/**
 * O IP de quem chamou, atrás do Traefik e do proxy da Cloudflare (revisão do #582). Um helper
 * só para a API (`common/client-ip-throttler.guard.ts`) e para a web (`lib/auth-guard.ts`,
 * `lib/client-ip.ts`): os dois tinham a mesma premissa errada, a de que o último salto do
 * `X-Forwarded-For` é o cliente.
 *
 * O último salto é quem conectou no Traefik. Em produção, `fat.ia.br` está atrás da Cloudflare,
 * e esse salto é um nó dela, compartilhado por muita gente: contar por ele punha a Anthropic, o
 * ChatGPT e um atacante no mesmo balde. Quando o salto é da Cloudflare, o cliente é o
 * `CF-Connecting-IP` (ou, sem ele, o salto anterior, que a Cloudflare acrescentou). Quando não
 * é, o `CF-Connecting-IP` é ignorado: quem chega direto na origem o forja à vontade.
 *
 * Mora no `@fatia/design` porque é o pacote que a API (pelo `dist/`) e a web já consomem.
 */

/**
 * As faixas publicadas da Cloudflare, de https://www.cloudflare.com/ips-v4 e
 * https://www.cloudflare.com/ips-v6, conferidas em 15/12/2026. Mudam raramente; quando mudarem,
 * um nó novo fora da lista só faz o teto voltar a contar pelo nó, sem abrir a origem.
 */
export const CLOUDFLARE_IPV4_RANGES: readonly string[] = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
];

export const CLOUDFLARE_IPV6_RANGES: readonly string[] = [
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

/** O endereço em bits (32 no IPv4, 128 no IPv6), ou null se não é um IP. */
function ipBits(raw: string): { v6: boolean; bits: number[] } | null {
  const ip = raw
    .trim()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]!
    .toLowerCase();
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const octets = v4.slice(1).map(Number);
    if (octets.some((o) => o > 255)) return null;
    return { v6: false, bits: octets.flatMap((o) => byteBits(o, 8)) };
  }
  if (!ip.includes(':') || ip.length > 45) return null;
  // IPv4 mapeado em IPv6 (::ffff:1.2.3.4) é o IPv4.
  const mapped = /^(?:0{0,4}:){0,5}(?:0{0,4}:)?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (mapped) return ipBits(mapped[1]!);
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - left.length - right.length;
  if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
  const groups = [...left, ...Array<string>(halves.length === 2 ? fill : 0).fill('0'), ...right];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return { v6: true, bits: groups.flatMap((g) => byteBits(parseInt(g, 16), 16)) };
}

function byteBits(n: number, width: number): number[] {
  return Array.from({ length: width }, (_, i) => (n >> (width - 1 - i)) & 1);
}

function inRange(ip: { v6: boolean; bits: number[] }, cidr: string): boolean {
  const [base, len] = cidr.split('/');
  const net = ipBits(base!);
  const prefix = Number(len);
  if (!net || net.v6 !== ip.v6) return false;
  for (let i = 0; i < prefix; i++) if (net.bits[i] !== ip.bits[i]) return false;
  return true;
}

/** O IP é de um nó da Cloudflare? */
export function isCloudflareIp(raw: string): boolean {
  const ip = ipBits(raw);
  if (!ip) return false;
  return (ip.v6 ? CLOUDFLARE_IPV6_RANGES : CLOUDFLARE_IPV4_RANGES).some((r) => inRange(ip, r));
}

/** Um IP válido e curto, sem espaço; senão undefined. */
function validIp(raw: string | null | undefined): string | undefined {
  const ip = raw?.trim();
  return ip && ip.length <= 64 && ipBits(ip) ? ip : undefined;
}

/**
 * O IP do cliente a partir do `X-Forwarded-For` (o Traefik acrescenta no fim quem conectou
 * nele) e do `CF-Connecting-IP`. Sem nada que sirva, undefined: quem chama decide o fallback.
 */
export function forwardedClientIp(
  forwardedFor: string | string[] | null | undefined,
  cfConnectingIp: string | string[] | null | undefined,
): string | undefined {
  const xff = Array.isArray(forwardedFor) ? forwardedFor.join(',') : (forwardedFor ?? '');
  const hops = xff
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const peer = hops[hops.length - 1];
  if (!peer || peer.length > 64) return undefined;
  if (!isCloudflareIp(peer)) return peer;
  const cf = Array.isArray(cfConnectingIp) ? cfConnectingIp[0] : cfConnectingIp;
  return validIp(cf) ?? validIp(hops[hops.length - 2]) ?? peer;
}
