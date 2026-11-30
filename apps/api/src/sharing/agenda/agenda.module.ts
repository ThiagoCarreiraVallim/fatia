import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { StorageModule } from '../../storage/storage.module';
import { AgendaAdminService } from './agenda-admin.service';
import { AgendaReminderJob } from './agenda-reminder.job';
import { AgendaController, AgendaTodayController } from './agenda.controller';
import { CommunityAgendaService } from './agenda.service';
import { ClearAgendaInterestTool } from './mcp/clear-agenda-interest.tool';
import { ListGroupAgendaTool } from './mcp/list-group-agenda.tool';
import { RegisterAgendaSessionTool } from './mcp/register-agenda-session.tool';
import { SetAgendaInterestTool } from './mcp/set-agenda-interest.tool';

/**
 * A agenda da comunidade (#397, ADR 042). Mora em `sharing/` porque é rota de
 * grupo (o `GroupRoleGuard` e a matriz de `permissions.ts`), mas em módulo
 * próprio: só depende do Prisma, dos avisos e das mídias. As tools MCP são só
 * do aluno; montar a agenda fica no painel.
 */
@Module({
  imports: [CommonModule, NotificationsModule, StorageModule],
  controllers: [AgendaController, AgendaTodayController],
  providers: [
    CommunityAgendaService,
    AgendaAdminService,
    AgendaReminderJob,
    ListGroupAgendaTool,
    SetAgendaInterestTool,
    ClearAgendaInterestTool,
    RegisterAgendaSessionTool,
  ],
  exports: [CommunityAgendaService, AgendaAdminService],
})
export class AgendaModule {}
