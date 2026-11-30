import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  type CurrentUserPayload,
} from '../../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../../common/user-throttler.guard';
import { RequireGroupAction, SelfOnly } from '../decorators/require-group-action.decorator';
import { GroupRoleGuard } from '../guards/group-role.guard';
import { AgendaAdminService } from './agenda-admin.service';
import {
  AgendaPreferencesDto,
  AgendaRangeQueryDto,
  CancelOccurrenceDto,
  ClassBodyDto,
  EventBodyDto,
  OccurrencePatchDto,
} from './agenda.dto';
import { CommunityAgendaService } from './agenda.service';

/**
 * A agenda da comunidade (#397, ADR 042). A ocorrência vai na URL pela chave
 * (`c.<classId>.<YYYY-MM-DD>` ou `e.<eventId>`), sempre sob o `:groupId`: a de
 * outra comunidade é 404.
 *
 * Membro (`agenda.read`): `GET /groups/:groupId/agenda`, o detalhe em
 * `GET …/agenda/occurrences/:occurrenceId`, o "Vou" em
 * `PUT|DELETE …/agenda/:occurrenceId/interest`, "Registrar a aula" em
 * `POST …/agenda/:occurrenceId/register-session` e as preferências em
 * `GET|PUT …/agenda/preferences`. O Hoje lê `GET /agenda/today`.
 *
 * Equipe (`agenda.manage`): `GET …/agenda/manage`, o CRUD em
 * `…/agenda/classes` e `…/agenda/events`, "editar esta" em
 * `PATCH …/agenda/:occurrenceId` e cancelar em
 * `POST|DELETE …/agenda/:occurrenceId/cancel`. Sem tool MCP para a equipe.
 */
@Controller('groups/:groupId/agenda')
@UseGuards(GroupRoleGuard)
export class AgendaController {
  constructor(
    private readonly agenda: CommunityAgendaService,
    private readonly admin: AgendaAdminService,
  ) {}

  // ---------------------------------------------------------------- membro

  @Get()
  @RequireGroupAction('agenda.read')
  list(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Query() q: AgendaRangeQueryDto,
  ) {
    return this.agenda.list(user.id, groupId, q);
  }

  @Get('preferences')
  @RequireGroupAction('agenda.read')
  preferences(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.agenda.preferences(user.id, groupId);
  }

  @Put('preferences')
  @RequireGroupAction('agenda.read')
  setPreferences(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: AgendaPreferencesDto,
  ) {
    return this.agenda.setPreferences(user.id, groupId, dto);
  }

  @Get('occurrences/:occurrenceId')
  @RequireGroupAction('agenda.read')
  detail(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
  ) {
    return this.agenda.detail(user.id, groupId, occurrenceId);
  }

  @Put(':occurrenceId/interest')
  @RequireGroupAction('agenda.read')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  setInterest(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
  ) {
    return this.agenda.setInterest(user.id, groupId, occurrenceId);
  }

  @Delete(':occurrenceId/interest')
  @RequireGroupAction('agenda.read')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  clearInterest(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
  ) {
    return this.agenda.clearInterest(user.id, groupId, occurrenceId);
  }

  @Post(':occurrenceId/register-session')
  @HttpCode(200)
  @RequireGroupAction('agenda.read')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  registerSession(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
  ) {
    return this.agenda.registerSession(user.id, groupId, occurrenceId);
  }

  // ---------------------------------------------------------------- equipe

  @Get('manage')
  @RequireGroupAction('agenda.manage')
  manage(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Query() q: AgendaRangeQueryDto,
  ) {
    return this.admin.manage(user.id, groupId, q);
  }

  @Get('classes/:classId')
  @RequireGroupAction('agenda.manage')
  getClass(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('classId', ParseUUIDPipe) classId: string,
  ) {
    return this.admin.getClass(user.id, groupId, classId);
  }

  @Post('classes')
  @RequireGroupAction('agenda.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  createClass(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: ClassBodyDto,
  ) {
    return this.admin.createClass(user.id, groupId, dto);
  }

  @Patch('classes/:classId')
  @RequireGroupAction('agenda.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  updateClass(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: ClassBodyDto,
  ) {
    return this.admin.updateClass(user.id, groupId, classId, dto);
  }

  @Post('classes/:classId/duplicate')
  @RequireGroupAction('agenda.manage')
  duplicateClass(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('classId', ParseUUIDPipe) classId: string,
  ) {
    return this.admin.duplicateClass(user.id, groupId, classId);
  }

  @Delete('classes/:classId')
  @RequireGroupAction('agenda.manage')
  deleteClass(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('classId', ParseUUIDPipe) classId: string,
  ) {
    return this.admin.deleteClass(user.id, groupId, classId);
  }

  @Get('events/:eventId')
  @RequireGroupAction('agenda.manage')
  getEvent(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.admin.getEvent(user.id, groupId, eventId);
  }

  @Post('events')
  @RequireGroupAction('agenda.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  createEvent(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: EventBodyDto,
  ) {
    return this.admin.createEvent(user.id, groupId, dto);
  }

  @Patch('events/:eventId')
  @RequireGroupAction('agenda.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  updateEvent(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: EventBodyDto,
  ) {
    return this.admin.updateEvent(user.id, groupId, eventId, dto);
  }

  @Post('events/:eventId/duplicate')
  @RequireGroupAction('agenda.manage')
  duplicateEvent(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.admin.duplicateEvent(user.id, groupId, eventId);
  }

  @Delete('events/:eventId')
  @RequireGroupAction('agenda.manage')
  deleteEvent(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.admin.deleteEvent(user.id, groupId, eventId);
  }

  @Patch(':occurrenceId')
  @RequireGroupAction('agenda.manage')
  editOccurrence(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
    @Body() dto: OccurrencePatchDto,
  ) {
    return this.admin.editOccurrence(user.id, groupId, occurrenceId, dto);
  }

  @Post(':occurrenceId/cancel')
  @HttpCode(200)
  @RequireGroupAction('agenda.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  cancel(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
    @Body() dto: CancelOccurrenceDto,
  ) {
    return this.admin.cancelOccurrence(user.id, groupId, occurrenceId, dto);
  }

  @Delete(':occurrenceId/cancel')
  @RequireGroupAction('agenda.manage')
  restore(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('occurrenceId') occurrenceId: string,
  ) {
    return this.admin.restoreOccurrence(user.id, groupId, occurrenceId);
  }
}

/** O cartão do Hoje (Al-H1b): as aulas de hoje com "Vou", de todas as comunidades da pessoa. */
@Controller('agenda')
export class AgendaTodayController {
  constructor(private readonly agenda: CommunityAgendaService) {}

  @Get('today')
  @SelfOnly()
  today(@CurrentUser() user: CurrentUserPayload) {
    return this.agenda.today(user.id);
  }
}
