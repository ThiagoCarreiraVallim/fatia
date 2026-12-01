import { Injectable } from '@nestjs/common';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { HabitService, type HabitCreateInput } from '../habit.service';
import { habitFields } from './habit-schema';

@Injectable()
@McpTool()
export class CreateHabitTool implements McpToolDef {
  constructor(private readonly habits: HabitService) {}
  readonly name = 'create_habit';
  readonly title = 'Criar hábito';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly aiCategory = 'GOALS' as const;
  readonly description =
    'Cria um hábito da pessoa. Até 20 hábitos. ' +
    'Exemplo: {"name":"Alongar","kind":"DURATION","target":10,"frequency":"DAILY","reminderTime":"19:00"} ' +
    'Exemplo (sim/não, seg/qua/sex): {"name":"Correr","kind":"BOOLEAN","frequency":"WEEKDAYS","weekdays":[1,3,5]}';
  readonly inputSchema = habitFields;
  execute(input: HabitCreateInput, { userId, timezone }: McpToolContext) {
    return this.habits.create({ userId, timezone }, input);
  }
}
