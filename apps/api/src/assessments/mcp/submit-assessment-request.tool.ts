import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import type { AssessmentInputKey } from '../assessment-math';
import { AssessmentService } from '../assessment.service';
import { ASSESSMENT_NOTES, ASSESSMENT_TAKEN_ON, ASSESSMENT_VALUES_SHAPE } from './assessment-input';

type ValuesInput = Partial<Record<AssessmentInputKey, number>> & {
  takenOn?: string;
  notes?: string;
};

/** Avaliação física da própria pessoa (#383). */
@Injectable()
@McpTool()
export class SubmitAssessmentRequestTool implements McpToolDef {
  constructor(private readonly assessments: AssessmentService) {}
  readonly name = 'submit_assessment_request';
  readonly title = 'Enviar avaliação pedida';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly description =
    'Responde um pedido de avaliação da equipe com as medidas e conclui o pedido. Só o que for ' +
    'enviado vai; a equipe só vê os valores se a pessoa compartilhar Corpo com a comunidade. ' +
    'As métricas próprias vão em `custom`, com o `metricId` de list_assessment_requests. ' +
    'Exemplo: {"requestId":"3f1c2a9e-8b7d-4c6e-9a1b-2d3e4f5a6b7c","weightKg":70.2,"waistCm":78}';
  readonly inputSchema = {
    requestId: z.string().uuid().describe('Id do pedido (de list_assessment_requests)'),
    takenOn: ASSESSMENT_TAKEN_ON,
    ...ASSESSMENT_VALUES_SHAPE,
    custom: z
      .array(z.object({ metricId: z.string().uuid(), value: z.number() }))
      .max(10)
      .optional()
      .describe('Valores das métricas próprias do pedido'),
    notes: ASSESSMENT_NOTES,
  } as const;
  execute(
    input: ValuesInput & { requestId: string; custom?: Array<{ metricId: string; value: number }> },
    { userId, timezone }: McpToolContext,
  ) {
    const { requestId, ...dto } = input;
    return this.assessments.submit(userId, timezone, requestId, dto);
  }
}
