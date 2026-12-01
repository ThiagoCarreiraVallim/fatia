import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ReportEmailService } from './report-email.service';
import { AssessmentsModule } from '../assessments/assessments.module';
import {
  GroupAssessmentRequestsController,
  StudentAssessmentsController,
} from './assessment-team.controller';
import { AssessmentTeamService } from './assessment-team.service';
import { Module } from '@nestjs/common';
import { CheckinController } from './checkin.controller';
import { CheckinService } from './checkin.service';
import { GroupHabitsController } from './group-habit.controller';
import { GroupHabitService } from './group-habit.service';
import { ListGymVisitsTool } from './mcp/list-gym-visits.tool';
import { MyVisitsController } from './visits.controller';
import { DemoSessionModule } from '../auth/demo-session.module';
import { CommunitySetupService } from './community-setup.service';
import { DemoController } from './demo.controller';
import { SetupController } from './setup.controller';
import { DemoService } from './demo.service';
import { CommonModule } from '../common/common.module';
import { GoalsModule } from '../goals/goals.module';
import { NutritionModule } from '../nutrition/nutrition.module';
import { ProgressModule } from '../progress/progress.module';
import { WorkoutModule } from '../workout/workout.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SocialModule } from '../social/social.module';
import { StorageModule } from '../storage/storage.module';
import { ChallengeController } from './challenge.controller';
import { ChallengeService } from './challenge.service';
import { ChallengeCheckinService } from './challenge-checkin.service';
import { ModerationController } from './moderation.controller';
import { PostController } from './post.controller';
import { AnnouncementController } from './announcement.controller';
import { AnnouncementService } from './announcement.service';
import { PanelController } from './panel.controller';
import { PanelService } from './panel.service';
import { BlockController } from './block.controller';
import { BlockService } from './block.service';
import { ForYouController } from './for-you.controller';
import { ForYouService } from './for-you.service';
import { PostService } from './post.service';
import { CommentOnGroupPostTool } from './mcp/comment-on-group-post.tool';
import { CreateGroupPostTool } from './mcp/create-group-post.tool';
import { ListGroupPostsTool } from './mcp/list-group-posts.tool';
import { GetGroupPollTool } from './mcp/get-group-poll.tool';
import { VoteGroupPollTool } from './mcp/vote-group-poll.tool';
import { ListBlockedUsersTool } from './mcp/list-blocked-users.tool';
import { BlockUserTool } from './mcp/block-user.tool';
import { UnblockUserTool } from './mcp/unblock-user.tool';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { GroupExerciseController } from './group-exercise.controller';
import { GroupExerciseService } from './group-exercise.service';
import { GroupAgentController } from './group-agent.controller';
import { GroupAgentService } from './group-agent.service';
import { AdoptGroupPlanTool } from './mcp/adopt-group-plan.tool';
import { ListGroupPlansTool } from './mcp/list-group-plans.tool';
import { ListGroupTipsTool } from './mcp/list-group-tips.tool';
import { GetChallengeLeaderboardTool } from './mcp/get-challenge-leaderboard.tool';
import { JoinGroupChallengeTool } from './mcp/join-group-challenge.tool';
import { ListGroupChallengesTool } from './mcp/list-group-challenges.tool';
import { AccessAuditService } from './access-audit.service';
import { ConsentService } from './consent.service';
import { GroupService } from './group.service';
import { InviteService } from './invite.service';
import { MemberAdminService } from './member-admin.service';
import { TeamService } from './team.service';
import { BillingModule } from '../billing/billing.module';
import { MembershipService } from './membership.service';
import { PlanMaterializerService } from './plan-materializer.service';
import { ProfessionalAccessService } from './professional-access.service';
import { ProfessionalLinkService } from './professional-link.service';
import { StudentViewService } from './student-view.service';
import { ConsentController } from './consent.controller';
import { ProfessionalController } from './professional.controller';
import { ListGroupBenefitsTool } from './mcp/list-group-benefits.tool';
import { GetMyChallengeProgressTool } from './mcp/get-my-challenge-progress.tool';
import { ListGroupExerciseGuidesTool } from './mcp/list-group-exercise-guides.tool';
import { BenefitController } from './benefit.controller';
import { WelcomeController } from './welcome.controller';
import { WelcomeService } from './welcome.service';
import { BenefitService } from './benefit.service';
import { SharingController } from './sharing.controller';
import { GroupRoleGuard } from './guards/group-role.guard';
import { GetStudentProgressTool } from './mcp/get-student-progress.tool';
import { GrantDataSharingTool } from './mcp/grant-data-sharing.tool';
import { JoinGroupTool } from './mcp/join-group.tool';
import { LeaveGroupTool } from './mcp/leave-group.tool';
import { ListDataAccessLogTool } from './mcp/list-data-access-log.tool';
import { ListDataSharingTool } from './mcp/list-data-sharing.tool';
import { ListMyGroupsTool } from './mcp/list-my-groups.tool';
import { ListMyStudentsTool } from './mcp/list-my-students.tool';
import { RevokeDataSharingTool } from './mcp/revoke-data-sharing.tool';
import { GetGroupInviteTool } from './mcp/get-group-invite.tool';
import { AcceptGroupInviteTool } from './mcp/accept-group-invite.tool';
import { SetGroupSharingTool } from './mcp/set-group-sharing.tool';
import { PlanCopyService } from './plan-copy.service';
import { NutritionCopyService } from './nutrition-copy.service';
import { PlanOfferService } from './plan-offer.service';
import { PlanSendController } from './plan-send.controller';
import { PlanSendService } from './plan-send.service';
import { MemberFileController, MyMemberNotesController } from './member-file.controller';
import { MemberFileService } from './member-file.service';
import { PlanProgramsController } from './plan-programs.controller';
import { PlanProgramsService } from './plan-programs.service';
import { MemberNoteService } from './member-note.service';
import { PlanOfferController } from './plan-offer.controller';
import { ListPlanOffersTool } from './mcp/list-plan-offers.tool';
import { AcceptPlanOfferTool } from './mcp/accept-plan-offer.tool';
import { DeclinePlanOfferTool } from './mcp/decline-plan-offer.tool';
import { AgendaModule } from './agenda/agenda.module';
import { QuestionnaireAnswerController } from './questionnaire-answer.controller';
import { InPersonSessionController } from './in-person-session.controller';
import { InPersonSessionService } from './in-person-session.service';
import { InPersonCleanupJob } from './in-person-cleanup.job';
import { QuestionnaireAnswerService } from './questionnaire-answer.service';
import { QuestionnaireController } from './questionnaire.controller';
import { QuestionnaireService } from './questionnaire.service';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';
import { AnswerQuestionnaireTool } from './mcp/answer-questionnaire.tool';
import { GetQuestionnaireTool } from './mcp/get-questionnaire.tool';
import { ListPendingQuestionnairesTool } from './mcp/list-pending-questionnaires.tool';

/**
 * Toda a lógica de grupo e vínculo profissional do produto (ADR 014).
 *
 * A #153 entregou o modelo e as invariantes; a #154 acrescenta o ciclo de vida
 * do grupo (criar, pedir entrada, aprovar, sair, remover) e a revogação em
 * massa que faz a saída de fato encerrar a leitura; a #155 torna o
 * consentimento operável (conceder, ver, revogar, ler a trilha) e a #156
 * publica a matriz de papéis com guarda de rota; a #157 põe o painel do
 * profissional em pé — e ele é **só leitura**, porque a direção
 * profissional → aluno da ADR 014 é oferta + aceite, não escrita em nome de
 * outro.
 *
 * A direção contrária — profissional/criador → aluno — é **cópia**, e quem a faz
 * é o `PlanMaterializerService` (#162), a única máquina de materialização do
 * repositório. O `ContentService` (Fase 7) é a porta dos planos prontos e das
 * dicas que a equipe publica; o membro adota pelo REST e pelas tools daqui. O
 * `ChallengeService` (Fase 8a) é a porta dos desafios; o placar é calculado em
 * `social/`, que só recebe os participantes do desafio da URL. O `PostService`
 * (Fase 8b) é o mural, e a moderação dele. Oferta aceita (#157) e plano pronto adotado (#162) são a mesma
 * cópia com portas de entrada diferentes; duas implementações divergiriam no
 * primeiro campo novo de `WorkoutPlan`.
 *
 * **Papel e consentimento são duas camadas, e ficam separadas de propósito**
 * (#156): `GroupRoleGuard` + `permissions.ts` governam administração de grupo;
 * `ProfessionalLink` + `ProfessionalAccessService` governam leitura de dado de
 * saúde. Fundi-los obrigaria toda rota de domínio a saber que grupo existe.
 *
 * As tools MCP daqui são as do lado do **aluno**, mais as duas do painel do
 * profissional (#157). Criar grupo, aprovar entrada e remover membro ficam em
 * REST — painel de dono é superfície B2B, não é o app do usuário.
 *
 * Os módulos de domínio **não** importam este módulo. A dependência corre no
 * outro sentido, e é por isso que os módulos de domínio aparecem em `imports`
 * aqui: quem lê em nome de outro chama `assertReadable`, recebe um `userId`, e
 * daí em diante usa os services de domínio como qualquer dono usa. Nenhum deles
 * mudou uma linha para isso acontecer.
 */
@Module({
  imports: [
    CommonModule,
    WorkoutModule,
    ProgressModule,
    NutritionModule,
    GoalsModule,
    NotificationsModule,
    StorageModule,
    SocialModule,
    BillingModule,
    DemoSessionModule,
    // A agenda (#397): módulo próprio, e as tools dela entram onde o SharingModule entra.
    AgendaModule,
    AssessmentsModule,
  ],
  controllers: [
    SetupController,
    GroupAssessmentRequestsController,
    StudentAssessmentsController,
    DemoController,
    SharingController,
    ConsentController,
    ProfessionalController,
    ContentController,
    GroupExerciseController,
    GroupAgentController,
    ChallengeController,
    PostController,
    AnnouncementController,
    PanelController,
    BlockController,
    ForYouController,
    ModerationController,
    PlanOfferController,
    BenefitController,
    WelcomeController,
    MemberFileController,
    PlanProgramsController,
    PlanSendController,
    MyMemberNotesController,
    ReviewController,
    ReportController,
    QuestionnaireController,
    AutomationController,
    QuestionnaireAnswerController,
    InPersonSessionController,
    GroupHabitsController,
    CheckinController,
    MyVisitsController,
  ],
  providers: [
    InPersonSessionService,
    InPersonCleanupJob,
    CommunitySetupService,
    GroupHabitService,
    CheckinService,
    ListGymVisitsTool,
    AssessmentTeamService,
    ProfessionalAccessService,
    ProfessionalLinkService,
    StudentViewService,
    AccessAuditService,
    ConsentService,
    GroupService,
    MembershipService,
    InviteService,
    MemberAdminService,
    TeamService,
    PlanMaterializerService,
    DemoService,
    PlanCopyService,
    NutritionCopyService,
    PlanOfferService,
    MemberFileService,
    PlanProgramsService,
    PlanSendService,
    MemberNoteService,
    ReviewService,
    ReportService,
    ReportEmailService,
    ContentService,
    GroupExerciseService,
    GroupAgentService,
    ChallengeService,
    ChallengeCheckinService,
    PostService,
    AnnouncementService,
    PanelService,
    BlockService,
    ForYouService,
    BenefitService,
    WelcomeService,
    QuestionnaireService,
    AutomationService,
    QuestionnaireAnswerService,
    GroupRoleGuard,
    ListMyGroupsTool,
    JoinGroupTool,
    LeaveGroupTool,
    GetGroupInviteTool,
    AcceptGroupInviteTool,
    SetGroupSharingTool,
    ListDataSharingTool,
    GrantDataSharingTool,
    RevokeDataSharingTool,
    ListDataAccessLogTool,
    ListMyStudentsTool,
    GetStudentProgressTool,
    ListGroupPlansTool,
    AdoptGroupPlanTool,
    ListGroupTipsTool,
    ListGroupBenefitsTool,
    ListGroupExerciseGuidesTool,
    ListGroupChallengesTool,
    GetChallengeLeaderboardTool,
    GetMyChallengeProgressTool,
    JoinGroupChallengeTool,
    ListGroupPostsTool,
    GetGroupPollTool,
    VoteGroupPollTool,
    ListBlockedUsersTool,
    BlockUserTool,
    UnblockUserTool,
    CreateGroupPostTool,
    CommentOnGroupPostTool,
    ListPlanOffersTool,
    AcceptPlanOfferTool,
    DeclinePlanOfferTool,
    ListPendingQuestionnairesTool,
    GetQuestionnaireTool,
    AnswerQuestionnaireTool,
  ],
  exports: [
    AgendaModule,
    ProfessionalAccessService,
    ProfessionalLinkService,
    ConsentService,
    GroupService,
    MembershipService,
    InviteService,
    StudentViewService,
    PlanMaterializerService,
    DemoService,
    ContentService,
    GroupExerciseService,
    GroupAgentService,
    ChallengeService,
    PlanOfferService,
    QuestionnaireService,
    CheckinService,
    // O assistente da equipe (#411) lê e envia pelos mesmos services do painel.
    ReviewService,
    PlanSendService,
  ],
})
export class SharingModule {}
