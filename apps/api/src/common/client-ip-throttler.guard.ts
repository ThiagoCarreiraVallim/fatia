import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { forwardedClientIp } from '@fatia/design';

/**
 * O IP do visitante que a web repassa quando a chamada sai do SSR dela (#416,
 * revisão #508): sem ele, toda chamada da web chegava com o IP do servidor da
 * web, e o teto por IP virava um balde só para todos os visitantes.
 */
export const CLIENT_IP_HEADER = 'x-fatia-client-ip';
/** `<ts>.<hmac>`: HMAC-SHA256 de `<ip>|<ts>` com `CLIENT_IP_SECRET`, em base64url. */
export const CLIENT_IP_SIG_HEADER = 'x-fatia-client-ip-sig';
/** A assinatura vale por 2 minutos: copiada de um log, logo deixa de servir. */
const SIG_MAX_AGE_MS = 2 * 60_000;

function header(req: Request, name: string): string {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

function signedIp(req: Request, secret: string | undefined, now: number): string | null {
  if (!secret) return null;
  const ip = header(req, CLIENT_IP_HEADER).trim();
  const [ts, sig] = header(req, CLIENT_IP_SIG_HEADER).split('.');
  const t = Number(ts);
  if (!ip || ip.length > 64 || !sig || !Number.isFinite(t) || Math.abs(now - t) > SIG_MAX_AGE_MS) {
    return null;
  }
  const want = createHmac('sha256', secret).update(`${ip}|${ts}`).digest();
  const got = Buffer.from(sig, 'base64url');
  return got.length === want.length && timingSafeEqual(got, want) ? ip : null;
}

/**
 * O IP de quem chamou. Primeiro o IP que a web assinou; senão o que o `forwardedClientIp`
 * tira do `X-Forwarded-For` e do `CF-Connecting-IP`: o último salto (quem conectou no
 * Traefik), ou, quando ele é um nó da Cloudflare, o cliente que ela repassa (revisão do #582).
 */
export function clientIp(
  req: Request,
  secret: string | undefined = process.env.CLIENT_IP_SECRET,
  now: number = Date.now(),
): string {
  const signed = signedIp(req, secret, now);
  if (signed) return signed;
  return (
    forwardedClientIp(req.headers['x-forwarded-for'], req.headers['cf-connecting-ip']) ??
    req.ip ??
    'anon'
  );
}

/** Teto por IP para as rotas públicas, sem login (`/api/public/`, #415 e #416) e o `/oauth/*` (#576). */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Request): Promise<string> {
    return Promise.resolve(clientIp(req));
  }
}
