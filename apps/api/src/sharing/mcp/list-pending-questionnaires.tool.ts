import { Injectable } from '@nestjs/common';
import { QuestionnaireAnswerService } from '../questionnaire-answer.service';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';

@Injectable()
@McpTool()
export class ListPendingQuestionnairesTool implements McpToolDef {
  constructor(private readonly answers: QuestionnaireAnswerService) {}
  readonly name = 'list_pending_questionnaires';
  readonly title = 'Questionários da equipe para responder';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'list' as const;
  readonly description =
    'Lista os questionários que a equipe da comunidade pediu ao usuário e ainda não foram ' +
    'enviados (status PENDING ou DRAFT, com rascunho salvo): título, quem pediu (fromName), ' +
    'comunidade, prazo (dueAt; overdue true = passou do prazo, mas ainda dá para responder) e ' +
    'quantas perguntas já têm resposta. Para ver as perguntas, use get_questionnaire com o ' +
    'responseId; para responder, answer_questionnaire.';
  readonly inputSchema = {} as const;
  async execute(_input: unknown, { userId }: McpToolContext) {
    return { pending: await this.answers.pending(userId) };
  }
}
