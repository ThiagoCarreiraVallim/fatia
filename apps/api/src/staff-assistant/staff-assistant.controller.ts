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
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import { RequireGroupAction } from '../sharing/decorators/require-group-action.decorator';
import { GroupRoleGuard } from '../sharing/guards/group-role.guard';
import { StaffAssistantService } from './staff-assistant.service';
import { STAFF_MESSAGE_MAX } from './staff-assistant.types';
import { StaffToolsService } from './staff-tools.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class StaffMessageDto {
  @IsUUID() conversationId!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(STAFF_MESSAGE_MAX)
  message!: string;
}

export class StaffRenameDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  title!: string;
}

export class StaffSearchDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}

export class StaffToolCallDto {
  @IsUUID() conversationId!: string;
  @IsOptional() @IsObject() arguments?: Record<string, unknown>;
}

/**
 * O assistente da equipe no painel (#411, Pn-36). Sem tool MCP: o canvas não
 * desenha MCP para a equipe (#343 segue pedindo ADR), e o MCP do aluno não
 * ganha dado de equipe. `tools/:name` é a volta do agente Python, com o Bearer
 * de quem pergunta; a comunidade é a da URL, e cada tool confere a própria ação.
 */
@Controller('groups/:groupId/assistant')
@UseGuards(GroupRoleGuard)
export class StaffAssistantController {
  constructor(
    private readonly assistant: StaffAssistantService,
    private readonly tools: StaffToolsService,
  ) {}

  /** O estado da tela: aceite, cota e se o papel usa. Aberto a toda a equipe do painel. */
  @Get()
  @RequireGroupAction('panel.overview')
  state(@CurrentUser() user: CurrentUserPayload, @Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.assistant.state(user.id, groupId);
  }

  @Post('consent')
  @HttpCode(200)
  @RequireGroupAction('assistant.use')
  accept(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.assistant.accept(user.id, groupId);
  }

  @Get('conversations')
  @RequireGroupAction('assistant.use')
  list(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Query() query: StaffSearchDto,
  ) {
    return this.assistant.list(user.id, groupId, query.q);
  }

  @Get('conversations/:id')
  @RequireGroupAction('assistant.use')
  get(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assistant.get(user.id, groupId, id);
  }

  @Patch('conversations/:id')
  @RequireGroupAction('assistant.use')
  rename(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffRenameDto,
  ) {
    return this.assistant.rename(user.id, groupId, id, dto.title);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  @RequireGroupAction('assistant.use')
  async remove(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.assistant.remove(user.id, groupId, id);
  }

  /** Um turno. O mesmo teto do chat do aluno: 20 por minuto por pessoa. */
  @Post('messages')
  @HttpCode(200)
  @RequireGroupAction('assistant.use')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  send(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: StaffMessageDto,
    @Req() req: Request,
  ) {
    return this.assistant.send(user.id, groupId, bearerOf(req), dto);
  }

  @Post('actions/:id/confirm')
  @HttpCode(200)
  @RequireGroupAction('assistant.use')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  confirm(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tools.confirm(user.id, groupId, id);
  }

  @Post('actions/:id/reject')
  @HttpCode(200)
  @RequireGroupAction('assistant.use')
  reject(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tools.reject(user.id, groupId, id);
  }

  /** A volta do agente: uma tool, com o Bearer de quem pergunta. */
  @Post('tools/:name')
  @HttpCode(200)
  @RequireGroupAction('assistant.use')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  tool(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('name') name: string,
    @Body() dto: StaffToolCallDto,
  ) {
    return this.tools.run(user.id, groupId, dto.conversationId, name, dto.arguments ?? {});
  }
}

function bearerOf(req: Request): string {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice('Bearer '.length).trim();
  throw new UnauthorizedException('Missing bearer token');
}
