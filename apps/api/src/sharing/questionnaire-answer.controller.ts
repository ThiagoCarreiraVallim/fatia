import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import { SelfOnly } from './decorators/require-group-action.decorator';
import {
  PostWorkoutAnswerDto,
  QuestionnaireAnswersDto,
  SubmitQuestionnaireDto,
} from './dto/questionnaire.dto';
import { GroupRoleGuard } from './guards/group-role.guard';
import { QuestionnaireAnswerService } from './questionnaire-answer.service';

/**
 * Questionários, lado de quem responde (#391, Al-S7 a S7e e Al-T5b). `@SelfOnly`
 * em tudo: a resposta é procurada com o `userId` de quem chama, e o
 * questionário do corpo no pós-treino precisa ser o que vale para a sessão.
 */
@Controller('questionnaires')
@UseGuards(GroupRoleGuard)
export class QuestionnaireAnswerController {
  constructor(private readonly answers: QuestionnaireAnswerService) {}

  @Get('pending')
  @SelfOnly()
  pending(@CurrentUser() user: CurrentUserPayload) {
    return this.answers.pending(user.id);
  }

  @Get('responses/:id')
  @SelfOnly()
  get(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.answers.get(user.id, id);
  }

  /** O rascunho, salvo a cada resposta: o app manda bastante, por isso o teto é alto. */
  @Put('responses/:id')
  @SelfOnly()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  saveDraft(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuestionnaireAnswersDto,
  ) {
    return this.answers.saveDraft(user.id, id, dto.answers);
  }

  @Post('responses/:id/submit')
  @HttpCode(200)
  @SelfOnly()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  submit(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitQuestionnaireDto,
  ) {
    return this.answers.submit(user.id, id, dto.answers);
  }

  @Post('sessions/:sessionId')
  @HttpCode(200)
  @SelfOnly()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  postWorkout(
    @CurrentUser() user: CurrentUserPayload,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: PostWorkoutAnswerDto,
  ) {
    return this.answers.answerPostWorkout(user.id, sessionId, dto);
  }
}
