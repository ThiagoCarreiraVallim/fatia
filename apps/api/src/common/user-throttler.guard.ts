import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { clientIp } from './client-ip-throttler.guard';
import type { CurrentUserPayload } from './decorators/current-user.decorator';

/**
 * Teto por **usuário** (e não por IP) para rotas autenticadas que custam algo
 * do lado de fora, como abrir checkout no provedor de pagamento. Mesma mecânica
 * do `InferenceThrottlerGuard`: `req.user` já vem do guard global.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Request): Promise<string> {
    const user = (req as Request & { user?: CurrentUserPayload }).user;
    // Sem login (a prévia do convite, #416): o IP do visitante, inclusive o que
    // a web assina quando chama do SSR, e não o IP do servidor da web.
    return Promise.resolve(user?.id ?? clientIp(req));
  }
}
