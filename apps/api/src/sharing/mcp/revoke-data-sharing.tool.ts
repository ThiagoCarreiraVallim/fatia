import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ConsentService } from '../consent.service';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';

@Injectable()
@McpTool()
export class RevokeDataSharingTool implements McpToolDef {
  constructor(private readonly consent: ConsentService) {}
  readonly name = 'revoke_data_sharing';
  readonly title = 'Revogar o acesso de um profissional';
  /**
   * `destructiveHint: true` desde a #568. Antes era `false` de propósito: revogar é o lado
   * seguro, e pedir confirmação para cortar o acesso põe fricção no controle do titular. Mas o
   * diretório do ChatGPT lista "access revocation" entre os destrutivos e diz que poder desfazer
   * não basta para `false`; anotação que não bate com a régua deles reprova na revisão. A
   * fricção é um clique de confirmação no cliente externo.
   *
   * No chat hospedado é restrita (#481): consentimento é decisão da pessoa, na tela, e não
   * pedido que a IA executa — nem o lado seguro dele.
   */
  readonly annotations = { readOnlyHint: false, destructiveHint: true, confirmableHint: false };
  readonly hostedInference = false;
  readonly appOnly = { screen: 'Comunidades', path: '/community' };
  readonly description =
    'Corta o acesso de um profissional aos dados do usuário, em todas as categorias de uma vez. ' +
    'Vale a partir da próxima requisição dele. O registro de que o acesso existiu permanece, ' +
    'para responder depois "quem teve acesso a quê, e quando" — o que some é a permissão. ' +
    'Exemplo: {"linkId":"11111111-2222-4333-8444-555555555555"}';
  readonly inputSchema = {
    linkId: z
      .string()
      .describe('ID da autorização a revogar, como devolvido por list_data_sharing'),
  } as const;
  async execute({ linkId }: { linkId: string }, { userId }: McpToolContext) {
    return this.consent.revoke(userId, linkId);
  }
}
