import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AccessAuditService } from '../sharing/access-audit.service';
import { ProfessionalAccessService } from '../sharing/professional-access.service';
import { AssessmentService } from './assessment.service';
import { AssessmentPdfController, AssessmentsController } from './assessments.controller';
import { CompareAssessmentsTool } from './mcp/compare-assessments.tool';
import { GetAssessmentTool } from './mcp/get-assessment.tool';
import { ListAssessmentRequestsTool } from './mcp/list-assessment-requests.tool';
import { ListAssessmentsTool } from './mcp/list-assessments.tool';
import { LogAssessmentTool } from './mcp/log-assessment.tool';
import { SubmitAssessmentRequestTool } from './mcp/submit-assessment-request.tool';

/**
 * Avaliação física (#383): o dado de Corpo da pessoa. As rotas da equipe
 * (pedir, ver com Corpo liberado, registrar junto) moram em `sharing/`, que
 * importa este módulo e chama o service com o `userId` que a porta de leitura
 * devolveu (ADR 014).
 *
 * A porta de leitura entra aqui também, só para a baixa do PDF gerado pela
 * equipe: sem estado, ela pode ter outra instância sem que o módulo dependa
 * de `SharingModule` (que depende deste).
 */
@Module({
  imports: [CommonModule, NotificationsModule],
  controllers: [AssessmentsController, AssessmentPdfController],
  providers: [
    AssessmentService,
    AccessAuditService,
    ProfessionalAccessService,
    ListAssessmentsTool,
    GetAssessmentTool,
    LogAssessmentTool,
    CompareAssessmentsTool,
    ListAssessmentRequestsTool,
    SubmitAssessmentRequestTool,
  ],
  exports: [AssessmentService],
})
export class AssessmentsModule {}
