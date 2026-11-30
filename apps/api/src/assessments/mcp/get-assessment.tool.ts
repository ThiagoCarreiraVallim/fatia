import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { AssessmentService } from '../assessment.service';

/** Avaliação física da própria pessoa (#383). */
@Injectable()
@McpTool()
export class GetAssessmentTool implements McpToolDef {
  constructor(private readonly assessments: AssessmentService) {}
  readonly name = 'get_assessment';
  readonly title = 'Ver avaliação física';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'report' as const;
  readonly description =
    'Uma avaliação física com todas as medidas. ' +
    'Exemplo: {"assessmentId":"3f1c2a9e-8b7d-4c6e-9a1b-2d3e4f5a6b7c"}';
  readonly inputSchema = {
    assessmentId: z.string().uuid().describe('Id da avaliação (de list_assessments)'),
  } as const;
  execute(input: { assessmentId: string }, { userId }: McpToolContext) {
    return this.assessments.get(userId, input.assessmentId);
  }
}
