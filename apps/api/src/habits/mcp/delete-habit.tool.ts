import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { HabitService } from '../habit.service';

@Injectable()
@McpTool()
export class DeleteHabitTool implements McpToolDef {
  constructor(private readonly habits: HabitService) {}
  readonly name = 'delete_habit';
  readonly title = 'Apagar hábito';
  readonly annotations = { readOnlyHint: false, destructiveHint: true, confirmableHint: false };
  readonly hostedInference = false;
  readonly appOnly = { screen: 'Hábitos', path: '/habits' };
  readonly description =
    'Apaga um hábito com as marcações e o lembrete dele. ' +
    'Exemplo: {"id":"11111111-2222-4333-8444-555555555555"}';
  readonly inputSchema = {
    id: z.string().uuid().describe('ID do hábito (de list_habits)'),
  } as const;
  execute({ id }: { id: string }, { userId, timezone }: McpToolContext) {
    return this.habits.remove({ userId, timezone }, id);
  }
}
