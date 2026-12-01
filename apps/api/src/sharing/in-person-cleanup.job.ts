import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InPersonSessionService } from './in-person-session.service';

const EVERY_MS = 5 * 60_000;

/**
 * Sessão presencial (#414): a cada 5 minutos, o pedido sem aceite com mais de
 * 2 h e o rascunho com mais de 24 h são cancelados e esvaziados, como o
 * DATA_RETENTION promete, sem depender de alguém abrir o app.
 */
@Injectable()
export class InPersonCleanupJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InPersonCleanupJob.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly inPerson: InPersonSessionService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.run(new Date()).catch((err: unknown) =>
        this.logger.warn(
          `Limpeza da sessão presencial falhou: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Uma rodada. Devolve quantas sessões foram limpas. */
  run(now: Date): Promise<number> {
    return this.inPerson.purgeExpired({}, now);
  }
}
