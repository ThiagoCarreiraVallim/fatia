import { Injectable } from '@nestjs/common';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { AssessmentService } from '../assessment.service';

/** Avaliação física da própria pessoa (#383). */
@Injectable()
@McpTool()
export class ListAssessmentsTool implements McpToolDef {
  constructor(private readonly assessments: AssessmentService) {}
  readonly name = 'list_assessments';
  readonly title = 'Listar avaliações físicas';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'timeline' as const;
  readonly description =
    'Lista as avaliações físicas da pessoa, da mais recente para a mais antiga: data, quem ' +
    'registrou, peso, % de gordura, medidas, dobras, bioimpedância e testes. `toConfirm` traz ' +
    'as que a equipe registrou junto e esperam o aceite da pessoa no app.';
  readonly inputSchema = {} as const;
  execute(_input: Record<string, never>, { userId }: McpToolContext) {
    return this.assessments.list(userId);
  }

  /** O peso de cada avaliação, na ordem do tempo. Sem peso em nenhuma, não há linha. */
  artifact(result: unknown) {
    const { assessments } = result as Awaited<ReturnType<AssessmentService['list']>>;
    const events = assessments
      .filter((a) => a.values.weightKg !== null)
      .map((a) => ({ date: a.takenOn, value: a.values.weightKg }))
      .reverse();
    return events.length
      ? { kind: 'timeline', label: 'Peso nas avaliações', unit: 'kg', events }
      : null;
  }
}
