import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../../common/decorators/tool.decorator';
import { CommunityAgendaService } from '../agenda.service';

/** "Registrar a aula" (#397, Cm-24e): a aula vira treino do usuário, sem séries. */
@Injectable()
@McpTool()
export class RegisterAgendaSessionTool implements McpToolDef {
  constructor(private readonly agenda: CommunityAgendaService) {}
  readonly name = 'register_agenda_session';
  readonly title = 'Registrar a aula como treino';
  readonly annotations = { readOnlyHint: false, destructiveHint: false, confirmableHint: true };
  readonly hostedInference = false;
  readonly card = 'confirm' as const;
  readonly description =
    'Registra uma aula ou evento da agenda da comunidade como treino concluído do usuário, com ' +
    'o nome e a duração da aula e o horário dela (sem séries). Só depois do fim da aula e até 7 ' +
    'dias depois; uma vez por ocorrência (repetir devolve o mesmo treino, alreadyRegistered=true). ' +
    'Registre só se o usuário disse que foi. Aula cancelada responde 409. Exemplo: ' +
    '{"groupId":"11111111-2222-4333-8444-555555555555",' +
    '"occurrenceId":"c.66666666-7777-4888-9999-000000000000.2026-12-02"}';
  readonly inputSchema = {
    groupId: z.string().describe('ID da comunidade'),
    occurrenceId: z
      .string()
      .describe('O id da ocorrência, como devolvido por list_group_agenda (c.… ou e.…)'),
  } as const;
  async execute(input: { groupId: string; occurrenceId: string }, { userId }: McpToolContext) {
    return this.agenda.registerSession(userId, input.groupId, input.occurrenceId);
  }
}
