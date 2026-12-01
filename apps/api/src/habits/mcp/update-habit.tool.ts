import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { HabitService, type HabitUpdateInput } from '../habit.service';
import { habitFields } from './habit-schema';

@Injectable()
@McpTool()
export class UpdateHabitTool implements McpToolDef {
  constructor(private readonly habits: HabitService) {}
  readonly name = 'update_habit';
  readonly title = 'Mudar hábito';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly aiCategory = 'GOALS' as const;
  readonly description =
    'Muda um hábito ativo: só os campos enviados. As marcações já feitas ficam. ' +
    'Exemplo: {"id":"11111111-2222-4333-8444-555555555555","target":15}';
  readonly inputSchema = {
    id: z.string().uuid().describe('ID do hábito (de list_habits)'),
    name: habitFields.name.optional(),
    emoji: habitFields.emoji,
    kind: habitFields.kind.optional(),
    target: habitFields.target,
    unit: habitFields.unit,
    frequency: habitFields.frequency.optional(),
    weekdays: habitFields.weekdays,
    timesPerWeek: habitFields.timesPerWeek,
    reminderTime: habitFields.reminderTime,
  } as const;
  execute(
    { id, ...patch }: HabitUpdateInput & { id: string },
    { userId, timezone }: McpToolContext,
  ) {
    return this.habits.update({ userId, timezone }, id, patch);
  }
}
