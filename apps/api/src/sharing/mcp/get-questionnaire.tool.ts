import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { QuestionnaireAnswerService } from '../questionnaire-answer.service';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';

@Injectable()
@McpTool()
export class GetQuestionnaireTool implements McpToolDef {
  constructor(private readonly answers: QuestionnaireAnswerService) {}
  readonly name = 'get_questionnaire';
  readonly title = 'Questionário da equipe';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'list' as const;
  readonly description =
    'Lê um questionário que a equipe pediu ao usuário: as perguntas na ordem (id, type TEXT, ' +
    'CHOICE com options, SCALE de 1 a 5 com minLabel e maxLabel, NUMBER com unit, YES_NO; ' +
    'required diz se é obrigatória), o rascunho já salvo (answers, por id da pergunta), o ' +
    'prazo e quem vê as respostas (visibleToAuthorOnly true = só quem pediu). As respostas são ' +
    'dado de saúde: mostre ao usuário o que vai ser enviado antes de usar answer_questionnaire. ' +
    'Exemplo: {"responseId":"11111111-2222-4333-8444-555555555555"}';
  readonly inputSchema = {
    responseId: z
      .string()
      .uuid()
      .describe('ID da resposta (responseId em list_pending_questionnaires)'),
  } as const;
  execute(input: { responseId: string }, { userId }: McpToolContext) {
    return this.answers.get(userId, input.responseId);
  }
}
