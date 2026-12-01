import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CompareAssessmentsQueryDto } from '../assessments/dto/assessment.dto';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { AssessmentTeamService } from './assessment-team.service';
import { ConsentGoverned, RequireGroupAction } from './decorators/require-group-action.decorator';
import {
  AssessmentRequestsQueryDto,
  CreateAssessmentRequestDto,
  TeamRecordAssessmentDto,
} from './dto/assessment-team.dto';
import { GroupRoleGuard } from './guards/group-role.guard';

/**
 * Pedidos de avaliação física da comunidade (#383, Pn-17 e Pn-17c). Sem tool
 * MCP: pedir avaliação é administração da equipe. Nenhuma medida sai daqui.
 */
@Controller('groups/:groupId/assessments/requests')
@UseGuards(GroupRoleGuard)
export class GroupAssessmentRequestsController {
  constructor(private readonly team: AssessmentTeamService) {}

  @Post()
  @RequireGroupAction('member.assessments')
  create(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateAssessmentRequestDto,
  ) {
    return this.team.createRequests(user.id, groupId, dto);
  }

  @Get()
  @RequireGroupAction('member.assessments')
  list(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Query() q: AssessmentRequestsQueryDto,
  ) {
    return this.team.listRequests(user.id, groupId, q.membershipId);
  }

  /** "Lembrar" (Pn-17): o aviso de novo, uma vez por dia. */
  @Post(':requestId/remind')
  @RequireGroupAction('member.assessments')
  remind(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.team.remind(user.id, groupId, requestId);
  }

  @Delete(':requestId')
  @RequireGroupAction('member.assessments')
  cancel(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.team.cancelRequest(user.id, groupId, requestId);
  }
}

/**
 * O resultado das avaliações de uma pessoa (#383, Pn-05b). Dado de Corpo:
 * quem autoriza é o vínculo com Corpo liberado, conferido pela porta de
 * leitura, e cada chamada (inclusive a recusada) entra na trilha dela. O
 * titular sai da associação, nunca de um id de usuário.
 */
@Controller('professional/students')
@UseGuards(GroupRoleGuard)
export class StudentAssessmentsController {
  constructor(private readonly team: AssessmentTeamService) {}

  @Get(':membershipId/assessments')
  @ConsentGoverned()
  list(
    @CurrentUser() user: CurrentUserPayload,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ) {
    return this.team.studentAssessments(user.id, membershipId);
  }

  @Get(':membershipId/assessments/compare')
  @ConsentGoverned()
  compare(
    @CurrentUser() user: CurrentUserPayload,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Query() q: CompareAssessmentsQueryDto,
  ) {
    return this.team.compareForStudent(user.id, membershipId, q.a, q.b);
  }

  @Get(':membershipId/assessments/compare/pdf')
  @ConsentGoverned()
  comparePdf(
    @CurrentUser() user: CurrentUserPayload,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Query() q: CompareAssessmentsQueryDto,
  ) {
    return this.team.pdfForStudent(user.id, membershipId, q.a, q.b);
  }

  /** "Registrar avaliação" junto: nasce a confirmar pela pessoa, no app. */
  @Post(':membershipId/assessments')
  @ConsentGoverned()
  record(
    @CurrentUser() user: CurrentUserPayload,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: TeamRecordAssessmentDto,
  ) {
    return this.team.recordForStudent(user.id, membershipId, dto);
  }
}
