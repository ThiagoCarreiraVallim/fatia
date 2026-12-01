import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { HABIT_VALUE_MAX } from '../habit-rules';
import { todayInTz } from '../../progress/helpers/date-tz';
import { HabitService } from '../habit.service';

@Injectable()
@McpTool()
export class LogHabitTool implements McpToolDef {
  constructor(private readonly habits: HabitService) {}
  readonly name = 'log_habit';
  readonly title = 'Marcar hábito';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly aiCategory = 'DAY_LOG' as const;
  readonly description =
    'Marca o hábito num dia (hoje por padrão, até 30 dias para trás). BOOLEAN: value 1 = feito, ' +
    '0 = desfaz. COUNT e DURATION: o valor do dia (substitui o anterior). ' +
    'Exemplo: {"id":"11111111-2222-4333-8444-555555555555","value":1}';
  readonly inputSchema = {
    id: z.string().uuid().describe('ID do hábito (de list_habits)'),
    value: z.number().int().min(0).max(HABIT_VALUE_MAX).describe('Valor do dia; 0 desfaz'),
    date: z.string().optional().describe('YYYY-MM-DD; default hoje no fuso do user'),
  } as const;
  execute(
    { id, value, date }: { id: string; value: number; date?: string },
    { userId, timezone }: McpToolContext,
  ) {
    const dia = date ?? todayInTz(timezone);
    return this.habits.log({ userId, timezone }, id, dia, value);
  }
}
