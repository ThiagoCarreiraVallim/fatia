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
export class ListAssessmentRequestsTool implements McpToolDef {
  constructor(private readonly assessments: AssessmentService) {}
  readonly name = 'list_assessment_requests';
  readonly title = 'Listar avaliações pedidas';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'list' as const;
  readonly description =
    'Os pedidos de avaliação física da equipe ainda abertos: quem pediu, prazo, repetição, as ' +
    'seções e as métricas próprias pedidas. `OVERDUE` é o pedido com o prazo passado.';
  readonly inputSchema = {} as const;
  execute(_input: Record<string, never>, { userId }: McpToolContext) {
    return this.assessments.myRequests(userId);
  }

  artifact(result: unknown) {
    const list = result as Awaited<ReturnType<AssessmentService['myRequests']>>;
    if (list.length === 0) return null;
    return {
      kind: 'list',
      label: 'Avaliações pedidas',
      items: list.map((r) => ({
        title: r.title,
        detail: `${r.requestedByName ?? r.groupName} · até ${r.dueOn}${r.status === 'OVERDUE' ? ' · atrasada' : ''}`,
      })),
    };
  }
}
