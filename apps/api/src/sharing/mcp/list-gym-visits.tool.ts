import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { CheckinService } from '../checkin.service';

/**
 * As visitas à academia da própria pessoa (#390). Só leitura: o check-in é
 * pela câmera, lendo o QR da recepção, e não tem tool.
 */
@Injectable()
@McpTool()
export class ListGymVisitsTool implements McpToolDef {
  constructor(private readonly checkins: CheckinService) {}
  readonly name = 'list_gym_visits';
  readonly title = 'Listar visitas à academia';
  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };
  readonly hostedInference = false;
  readonly card = 'report' as const;
  readonly description =
    'Lista as visitas da pessoa às academias das comunidades dela, mais novas primeiro: ' +
    'comunidade, dia, hora (no fuso da comunidade) e se foi pelo QR ou registrada à mão na ' +
    'recepção. Uma visita por dia por comunidade. Registrar visita não tem tool: é lendo o QR ' +
    'da recepção no app.';
  readonly inputSchema = {
    limit: z.number().int().min(1).max(200).optional().describe('Quantas (padrão 50)'),
  } as const;
  execute({ limit }: { limit?: number }, { userId }: McpToolContext) {
    return this.checkins.mine(userId, { limit });
  }
}
