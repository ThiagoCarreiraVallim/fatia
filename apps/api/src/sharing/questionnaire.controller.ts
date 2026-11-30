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
import { RequireGroupAction } from './decorators/require-group-action.decorator';
import {
  CreateQuestionnaireDto,
  QuestionnaireDto,
  SendQuestionnaireDto,
} from './dto/questionnaire.dto';
import { GroupRoleGuard } from './guards/group-role.guard';
import { QuestionnaireService } from './questionnaire.service';

/**
 * Questionários da equipe (#391, Pn-29 e Pn-29b). O papel (`questionnaire.manage`,
 * dono e profissional) abre as rotas; a resposta só sai para quem pediu, pela
 * porta de leitura do service, com linha na trilha da pessoa. A ficha (#402)
 * lê as respostas da pessoa pelo `:membershipId`, que só encontra a pessoa.
 *
 * Administração da equipe: fica fora do MCP.
 */
@Controller('groups/:groupId')
@UseGuards(GroupRoleGuard)
export class QuestionnaireController {
  constructor(private readonly questionnaires: QuestionnaireService) {}

  @Get('questionnaires')
  @RequireGroupAction('questionnaire.manage')
  list(@CurrentUser() user: CurrentUserPayload, @Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.questionnaires.list(user.id, groupId);
  }

  @Get('questionnaires/templates')
  @RequireGroupAction('questionnaire.manage')
  templates(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.questionnaires.templates(user.id, groupId);
  }

  @Get('questionnaires/recipients')
  @RequireGroupAction('questionnaire.manage')
  recipients(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.questionnaires.recipients(user.id, groupId);
  }

  @Post('questionnaires')
  @RequireGroupAction('questionnaire.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  create(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateQuestionnaireDto,
  ) {
    return this.questionnaires.create(user.id, groupId, dto);
  }

  @Get('questionnaires/:id')
  @RequireGroupAction('questionnaire.manage')
  get(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.questionnaires.get(user.id, groupId, id);
  }

  @Patch('questionnaires/:id')
  @RequireGroupAction('questionnaire.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuestionnaireDto,
  ) {
    return this.questionnaires.update(user.id, groupId, id, dto);
  }

  @Delete('questionnaires/:id')
  @RequireGroupAction('questionnaire.manage')
  remove(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.questionnaires.remove(user.id, groupId, id);
  }

  @Post('questionnaires/:id/send')
  @RequireGroupAction('questionnaire.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  send(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendQuestionnaireDto,
  ) {
    return this.questionnaires.send(user.id, groupId, id, dto);
  }

  @Get('questionnaires/:id/responses')
  @RequireGroupAction('questionnaire.manage')
  responses(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.questionnaires.responses(user.id, groupId, id);
  }

  @Get('questionnaires/:id/responses/:responseId')
  @RequireGroupAction('questionnaire.manage')
  readResponse(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('responseId', ParseUUIDPipe) responseId: string,
  ) {
    return this.questionnaires.readResponse(user.id, groupId, id, responseId);
  }

  @Get('members/:membershipId/questionnaires')
  @RequireGroupAction('questionnaire.manage')
  member(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ) {
    return this.questionnaires.memberResponses(user.id, groupId, membershipId);
  }
}
