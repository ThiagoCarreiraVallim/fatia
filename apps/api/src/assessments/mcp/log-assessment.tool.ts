import { Injectable } from '@nestjs/common';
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
export class LogAssessmentTool implements McpToolDef {
  constructor(private readonly assessments: AssessmentService) {}
  readonly name = 'log_assessment';
  readonly title = 'Registrar avaliação física';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly description =
    'Registra uma avaliação física feita pela própria pessoa. Todas as medidas são opcionais, ' +
    'mas precisa de ao menos uma. Com as 7 dobras (Pollock 7), o % de gordura é calculado. O ' +
    'peso também vira um registro de peso. ' +
    'Exemplo: {"weightKg":70.2,"waistCm":78,"hipCm":96,"jumpCm":31}';
  readonly inputSchema = {
    takenOn: ASSESSMENT_TAKEN_ON,
    ...ASSESSMENT_VALUES_SHAPE,
    notes: ASSESSMENT_NOTES,
  } as const;
  execute(input: ValuesInput, { userId, timezone }: McpToolContext) {
    return this.assessments.create(userId, timezone, input);
  }
}
