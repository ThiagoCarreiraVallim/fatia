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
export class CompareAssessmentsTool implements McpToolDef {
  constructor(private readonly assessments: AssessmentService) {}
  readonly name = 'compare_assessments';
  readonly title = 'Comparar duas avaliações';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'comparison' as const;
  readonly description =
    'Compara duas avaliações físicas da pessoa: cada medida nas duas datas e a diferença ' +
    '(a mais antiga é a A). Só da própria pessoa, nunca entre pessoas. ' +
    'Exemplo: {"assessmentA":"3f1c2a9e-8b7d-4c6e-9a1b-2d3e4f5a6b7c","assessmentB":"7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d"}';
  readonly inputSchema = {
    assessmentA: z.string().uuid().describe('Id de uma avaliação'),
    assessmentB: z.string().uuid().describe('Id da outra avaliação'),
  } as const;
  execute(input: { assessmentA: string; assessmentB: string }, { userId }: McpToolContext) {
    return this.assessments.compare(userId, input.assessmentA, input.assessmentB);
  }

  /** "71,8 → 70,2 kg": as duas datas de cada medida, da mais antiga para a mais nova. */
  artifact(result: unknown) {
    const c = result as Awaited<ReturnType<AssessmentService['compare']>>;
    return {
      kind: 'comparison',
      label: `${c.a.takenOn} → ${c.b.takenOn}`,
      items: c.rows.map((r) => ({
        label: r.label,
        value: `${r.a ?? '—'} → ${r.b ?? '—'}`,
        unit: r.unit,
      })),
    };
  }
}
