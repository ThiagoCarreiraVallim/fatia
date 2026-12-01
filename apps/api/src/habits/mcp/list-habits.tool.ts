import { Injectable } from '@nestjs/common';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { HabitService } from '../habit.service';

@Injectable()
@McpTool()
export class ListHabitsTool implements McpToolDef {
  constructor(private readonly habits: HabitService) {}
  readonly name = 'list_habits';
  readonly title = 'Listar hábitos';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'report' as const;
  readonly description =
    'Lista os hábitos da pessoa e o dia de hoje: cada hábito com tipo, meta, frequência, ' +
    'se é para hoje, o valor marcado hoje, se está feito e a constância da semana ("2 de 3"). ' +
    'pending traz os hábitos que a equipe mandou e esperam resposta (aceitar ou recusar é no app).';
  readonly inputSchema = {} as const;
  execute(_input: Record<string, never>, { userId, timezone }: McpToolContext) {
    return this.habits.today({ userId, timezone });
  }
}
