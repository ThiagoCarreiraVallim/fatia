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
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import { CreateHabitDto, UpdateHabitDto } from '../habits/habit.dto';
import { RequireGroupAction } from './decorators/require-group-action.decorator';
import { GroupHabitParamDto, SendHabitDto } from './dto/habit.dto';
import { GroupHabitService } from './group-habit.service';
import { GroupRoleGuard } from './guards/group-role.guard';

/**
 * Hábitos da equipe (#390, Pn-34 e Pn-34b): a biblioteca da comunidade, o
 * envio e o estado de cada envio. Fora do MCP (administração da comunidade).
 */
@Controller('groups/:groupId/habits')
@UseGuards(GroupRoleGuard)
export class GroupHabitsController {
  constructor(private readonly habits: GroupHabitService) {}

  @Get()
  @RequireGroupAction('habit.send')
  list(@CurrentUser() user: CurrentUserPayload, @Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.habits.list(user.id, groupId);
  }

  @Post()
  @RequireGroupAction('habit.send')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  create(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateHabitDto,
  ) {
    return this.habits.create(user.id, groupId, dto);
  }

  @Patch(':id')
  @RequireGroupAction('habit.send')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param() p: GroupHabitParamDto,
    @Body() dto: UpdateHabitDto,
  ) {
    return this.habits.update(user.id, p.groupId, p.id, dto);
  }

  @Delete(':id')
  @RequireGroupAction('habit.send')
  remove(@CurrentUser() user: CurrentUserPayload, @Param() p: GroupHabitParamDto) {
    return this.habits.remove(user.id, p.groupId, p.id);
  }

  @Get(':id/recipients')
  @RequireGroupAction('habit.send')
  recipients(@CurrentUser() user: CurrentUserPayload, @Param() p: GroupHabitParamDto) {
    return this.habits.recipients(user.id, p.groupId, p.id);
  }

  @Post(':id/send')
  @HttpCode(200)
  @RequireGroupAction('habit.send')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  send(
    @CurrentUser() user: CurrentUserPayload,
    @Param() p: GroupHabitParamDto,
    @Body() dto: SendHabitDto,
  ) {
    return this.habits.send(user.id, p.groupId, p.id, dto.membershipIds);
  }

  @Get(':id/status')
  @RequireGroupAction('habit.send')
  status(@CurrentUser() user: CurrentUserPayload, @Param() p: GroupHabitParamDto) {
    return this.habits.status(user.id, p.groupId, p.id);
  }
}
