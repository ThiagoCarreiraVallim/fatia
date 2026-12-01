import {
  Injectable,
  Logger,
  Module,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { SharingModule } from '../sharing/sharing.module';
import { StaffAssistantController } from './staff-assistant.controller';
import { StaffAssistantService } from './staff-assistant.service';
import { StaffToolsService } from './staff-tools.service';

const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Apaga as conversas da equipe com mais de 90 dias, de 6 em 6 horas. */
@Injectable()
export class StaffConversationRetention implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StaffConversationRetention.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly assistant: StaffAssistantService) {}

  onModuleInit(): void {
    const run = () =>
      void this.assistant
        .purge(new Date())
        .catch((err: unknown) =>
          this.logger.warn({ err }, 'Falha ao apagar as conversas antigas da equipe'),
        );
    this.timer = setInterval(run, PURGE_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

/** O assistente da equipe no painel (#411). */
@Module({
  imports: [AiModule, SharingModule],
  controllers: [StaffAssistantController],
  providers: [StaffAssistantService, StaffToolsService, StaffConversationRetention],
})
export class StaffAssistantModule {}
