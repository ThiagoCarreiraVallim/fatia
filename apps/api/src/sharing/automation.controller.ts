import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import { AutomationService } from './automation.service';
import { RequireGroupAction } from './decorators/require-group-action.decorator';
import { CreateAutomationDto, UpdateAutomationDto } from './dto/automation.dto';
import { GroupRoleGuard } from './guards/group-role.guard';

/**
 * Automações da equipe (#409, Pn-31). O papel (`automation.manage`, dono e
 * profissional) abre as rotas; o service confere cada id dos parâmetros nesta
 * comunidade. Administração da comunidade: fica fora do MCP.
 */
@Controller('groups/:groupId/automations')
@UseGuards(GroupRoleGuard)
export class AutomationController {
  constructor(private readonly automations: AutomationService) {}

  @Get()
  @RequireGroupAction('automation.manage')
  list(@CurrentUser() user: CurrentUserPayload, @Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.automations.list(user.id, groupId);
  }

  @Get('options')
  @RequireGroupAction('automation.manage')
  options(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.automations.options(user.id, groupId);
  }

  @Post()
  @RequireGroupAction('automation.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  create(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateAutomationDto,
  ) {
    return this.automations.create(user.id, groupId, dto);
  }

  @Patch(':id')
  @RequireGroupAction('automation.manage')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAutomationDto,
  ) {
    return this.automations.update(user.id, groupId, id, dto);
  }

  @Post(':id/pause')
  @RequireGroupAction('automation.manage')
  pause(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.automations.pause(user.id, groupId, id);
  }

  @Post(':id/resume')
  @RequireGroupAction('automation.manage')
  resume(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.automations.resume(user.id, groupId, id);
  }

  @Delete(':id')
  @RequireGroupAction('automation.manage')
  remove(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.automations.remove(user.id, groupId, id);
  }
}
