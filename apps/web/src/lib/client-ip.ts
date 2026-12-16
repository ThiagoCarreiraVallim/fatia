import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { forwardedClientIp } from '@fatia/design';

/**
 * O IP do visitante para as chamadas que o SSR faz à API sem login (#416,
 * revisão #508). Sem ele, a API via só o IP do servidor da web, e o teto por
 * IP virava um balde só para todo mundo. Vai assinado com `CLIENT_IP_SECRET`
 * (o mesmo da API, `common/client-ip-throttler.guard.ts`); sem o segredo, nada
 * é mandado.
 */
export async function clientIpHeaders(): Promise<Record<string, string>> {
  const secret = process.env.CLIENT_IP_SECRET;
  if (!secret) return {};
  let h: Headers;
  try {
    h = await headers();
  } catch {
    return {};
  }
  // O mesmo IP que a API contaria (revisão do #582): o último salto, ou o cliente que a
  // Cloudflare repassa quando o salto é um nó dela.
  const ip = forwardedClientIp(h.get('x-forwarded-for'), h.get('cf-connecting-ip'));
  if (!ip) return {};
  const ts = String(Date.now());
  const sig = createHmac('sha256', secret).update(`${ip}|${ts}`).digest('base64url');
  return { 'x-fatia-client-ip': ip, 'x-fatia-client-ip-sig': `${ts}.${sig}` };
}
