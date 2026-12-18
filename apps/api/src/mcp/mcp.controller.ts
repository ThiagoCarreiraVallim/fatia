import { All, BadRequestException, Controller, Req, Res, UseGuards } from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { McpConnectionService } from '../auth/mcp-connection.service';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { McpThrottlerGuard } from './mcp-throttler.guard';
import { McpToolRegistry } from './mcp-tool.registry';
import { HEADER_SUPERFICIE, superficieDoHeader } from './intent/superficie';
import { ConfigService } from '@nestjs/config';
import { autoWriteFromRequest, revealsOwnerId } from './auto-write-header';
import { createMcpServer } from './mcp-server';

@UseGuards(McpThrottlerGuard)
// O transporte não tem sessão: um cliente pode gastar três requisições (`initialize`,
// `initialized` e a chamada) por tool. Com 60, o teste do plugin no ChatGPT levou 429.
@Throttle({ default: { ttl: 60_000, limit: 180 } })
@Controller('mcp')
export class McpController {
  constructor(
    private readonly registry: McpToolRegistry,
    private readonly connections: McpConnectionService,
    private readonly config: ConfigService,
  ) {}

  @All()
  async handle(@Req() req: Request, @Res() res: Response, @CurrentUser() user: CurrentUserPayload) {
    // "Último acesso" da tela Conectar sua IA (#388). Sem esperar e sem deixar
    // a falha subir: a ferramenta não pode pagar pela contabilidade da tela.
    const bearer = req.headers.authorization?.match(/^Bearer\s+(.+)$/)?.[1]?.trim();
    if (bearer) this.connections.touch(bearer).catch(() => undefined);
    // Antes de abrir o servidor: um header inválido é 400 com corpo legível, e não um erro
    // de protocolo no meio do JSON-RPC.
    const superficie = superficieDoHeader(req.headers[HEADER_SUPERFICIE]);
    if (superficie === 'intencao' && !this.registry.intencaoHabilitada()) {
      throw new BadRequestException(
        `${HEADER_SUPERFICIE}: intencao exige MCP_SUPERFICIE_INTENCAO ligada nesta instância.`,
      );
    }
    // Gravação automática só do agente hospedado, com a credencial de serviço dele (#385).
    const agentKey = this.config.get<string>('AGENT_API_KEY', '');
    const autoWrite = autoWriteFromRequest(req.headers, agentKey);
    const server = createMcpServer();
    this.registry.bindAll(
      server,
      {
        userId: user.id,
        timezone: user.timezone,
        revealOwnerId: revealsOwnerId(req.headers, agentKey),
        ...(autoWrite ? { autoWrite } : {}),
      },
      superficie,
    );

    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }
}
