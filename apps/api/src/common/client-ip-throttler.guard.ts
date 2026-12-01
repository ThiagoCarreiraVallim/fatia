import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * O IP de quem chamou. A API fica atrás do Traefik, que acrescenta esse IP no
 * fim do `X-Forwarded-For`; o começo do cabeçalho é o que o cliente mandou e
 * não vale.
 */
export function clientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const hops = (Array.isArray(xff) ? xff.join(',') : (xff ?? '')).split(',').map((s) => s.trim());
  return hops.filter(Boolean).pop() ?? req.ip ?? 'anon';
}

/** Teto por IP para as rotas públicas, sem login (`/api/public/`, #415 e #416). */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Request): Promise<string> {
    return Promise.resolve(clientIp(req));
  }
}
