import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../../common/decorators/tool.decorator';
import { CommunityAgendaService } from '../agenda.service';

/** Marcar "Vou" numa aula ou evento da agenda (#397). Interesse, nunca reserva. */
@Injectable()
@McpTool()
export class SetAgendaInterestTool implements McpToolDef {
  constructor(private readonly agenda: CommunityAgendaService) {}
  readonly name = 'set_agenda_interest';
  readonly title = 'Marcar "Vou" na agenda';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly description =
    'Marca "Vou" numa aula ou evento da agenda de uma comunidade do usuário. É só interesse: ' +
    'não reserva vaga nem confirma presença. Marque só a ocorrência que o usuário escolheu. ' +
    'Repetir não duplica. Aula cancelada ou que já terminou responde 409. O lembrete de 1 h ' +
    'antes segue a preferência do usuário na comunidade. Exemplo: ' +
    '{"groupId":"11111111-2222-4333-8444-555555555555",' +
    '"occurrenceId":"c.66666666-7777-4888-9999-000000000000.2026-12-02"}';
  readonly inputSchema = {
    groupId: z.string().describe('ID da comunidade'),
    occurrenceId: z
      .string()
      .describe('O id da ocorrência, como devolvido por list_group_agenda (c.… ou e.…)'),
  } as const;
  async execute(input: { groupId: string; occurrenceId: string }, { userId }: McpToolContext) {
    const r = await this.agenda.setInterest(userId, input.groupId, input.occurrenceId);
    return { occurrenceId: input.occurrenceId, interested: r.interested, going: r.going };
  }
}
