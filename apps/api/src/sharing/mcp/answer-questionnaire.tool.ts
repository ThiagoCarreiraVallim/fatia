import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { QuestionnaireAnswerService } from '../questionnaire-answer.service';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';

const answerValue = z.union([z.string().max(1000), z.number(), z.boolean()]);

@Injectable()
@McpTool()
export class AnswerQuestionnaireTool implements McpToolDef {
  constructor(private readonly answers: QuestionnaireAnswerService) {}
  readonly name = 'answer_questionnaire';
  readonly title = 'Responder questionário da equipe';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  // Sem categoria da IA: mandar dado de saúde para a equipe sempre pede o OK.
  readonly card = 'confirm' as const;
  readonly description =
    'Salva o rascunho (submit false) ou envia (submit true) as respostas de um questionário ' +
    'que a equipe pediu. answers é um objeto com o id da pergunta (de get_questionnaire) e o ' +
    'valor: texto, uma das options na CHOICE, inteiro de 1 a 5 na SCALE, número na NUMBER e ' +
    'true/false na YES_NO. O rascunho substitui o anterior inteiro; mande todas as respostas. ' +
    'Enviar exige as obrigatórias; as opcionais podem ficar de fora. Depois do prazo ainda ' +
    'envia, marcado como atrasado. Enviado não muda mais. Só quem pediu lê as respostas. ' +
    'Exemplo: {"responseId":"11111111-2222-4333-8444-555555555555","answers":' +
    '{"66666666-7777-4888-9999-000000000000":4},"submit":true}';
  readonly inputSchema = {
    responseId: z
      .string()
      .uuid()
      .describe('ID da resposta (responseId em list_pending_questionnaires)'),
    answers: z.record(z.string(), answerValue).describe('Respostas por id da pergunta'),
    submit: z
      .boolean()
      .optional()
      .describe('true envia para a equipe; false (padrão) só salva o rascunho'),
  } as const;
  execute(
    input: {
      responseId: string;
      answers: Record<string, string | number | boolean>;
      submit?: boolean;
    },
    { userId }: McpToolContext,
  ) {
    return input.submit
      ? this.answers.submit(userId, input.responseId, input.answers)
      : this.answers.saveDraft(userId, input.responseId, input.answers);
  }
}
