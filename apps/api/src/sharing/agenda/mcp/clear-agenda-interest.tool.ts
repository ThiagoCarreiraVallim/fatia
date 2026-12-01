import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../../common/decorators/tool.decorator';
import { CommunityAgendaService } from '../agenda.service';

/** Desmarcar "Vou" (#397). */
@Injectable()
@McpTool()
export class ClearAgendaInterestTool implements McpToolDef {
  constructor(private readonly agenda: CommunityAgendaService) {}
  readonly name = 'clear_agenda_interest';
  readonly title = 'Desmarcar "Vou" na agenda';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly description =
    'Desmarca o "Vou" do usuário numa aula ou evento da agenda de uma comunidade. Repetir não ' +
    'dá erro. Desmarcar não avisa ninguém e não muda treino já registrado. Exemplo: ' +
    '{"groupId":"11111111-2222-4333-8444-555555555555",' +
    '"occurrenceId":"e.66666666-7777-4888-9999-000000000000"}';
  readonly inputSchema = {
    groupId: z.string().describe('ID da comunidade'),
    occurrenceId: z
      .string()
      .describe('O id da ocorrência, como devolvido por list_group_agenda (c.… ou e.…)'),
  } as const;
  async execute(input: { groupId: string; occurrenceId: string }, { userId }: McpToolContext) {
    const r = await this.agenda.clearInterest(userId, input.groupId, input.occurrenceId);
    return { occurrenceId: input.occurrenceId, interested: r.interested, going: r.going };
  }
}
