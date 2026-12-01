import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { ASSESSMENT_FIELDS } from '../assessment-math';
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

  /** Uma linha por medida preenchida, com a unidade. */
  artifact(result: unknown) {
    const a = result as Awaited<ReturnType<AssessmentService['get']>>;
    const rows = [
      ...ASSESSMENT_FIELDS.filter((f) => a.values[f.key] !== null).map((f) => [
        f.label,
        `${a.values[f.key]} ${f.unit}`,
      ]),
      ...a.custom.map((c) => [c.name, `${c.value} ${c.unit}`]),
    ];
    return {
      kind: 'report',
      label: `Avaliação de ${a.takenOn}`,
      columns: ['Medida', 'Valor'],
      rows,
    };
  }
}
