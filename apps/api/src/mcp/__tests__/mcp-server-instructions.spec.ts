import { ConfigService } from '@nestjs/config';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Request, Response } from 'express';
import type { McpConnectionService } from '../../auth/mcp-connection.service';
import { servidaNa } from '../intent/superficie';
import { McpController } from '../mcp.controller';
import type { McpToolRegistry } from '../mcp-tool.registry';
import { carregarTools } from './support/catalogo-servido';

/**
 * As `instructions` do servidor MCP (#570).
 *
 * A doc da OpenAI pede "the most important details in the first 512 characters"
 * (https://developers.openai.com/plugins/build/mcp-server). O mesmo `/mcp` serve o Claude, cujo
 * diretório já aprovou o conector: o texto não pode falar de um cliente só, e tool citada tem de
 * existir no catálogo que os dois recebem.
 *
 * O controller roda de verdade; só o servidor MCP é trocado por um que guarda o que recebeu, e o
 * handshake real é refeito depois com esses mesmos argumentos.
 */

const constructed: unknown[][] = [];

jest.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: jest.fn().mockImplementation((...args: unknown[]) => {
    constructed.push(args);
    return {
      connect: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    };
  }),
}));
jest.mock('@modelcontextprotocol/sdk/server/streamableHttp.js', () => ({
  StreamableHTTPServerTransport: jest.fn().mockImplementation(() => ({
    handleRequest: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
  })),
}));

const { McpServer: RealMcpServer } = jest.requireActual<
  typeof import('@modelcontextprotocol/sdk/server/mcp.js')
>('@modelcontextprotocol/sdk/server/mcp.js');

const servedToolNames = new Set(
  carregarTools()
    .filter((tool) => servidaNa(tool, 'entidade'))
    .map((tool) => tool.name),
);

let serverArgs: unknown[];
let instructions: string;

beforeAll(async () => {
  const registry = {
    intencaoHabilitada: () => false,
    bindAll: jest.fn(),
  } as unknown as McpToolRegistry;
  const connections = { touch: jest.fn().mockResolvedValue(undefined) };
  const controller = new McpController(
    registry,
    connections as unknown as McpConnectionService,
    new ConfigService({}),
  );
  const req = { headers: {}, body: {} } as Request;
  const res = { on: jest.fn() } as unknown as Response;
  await controller.handle(req, res, {
    id: 'user-a',
    email: 'a@test.local',
    role: 'USER' as const,
    timezone: 'UTC',
  });
  serverArgs = constructed[0];
  const options = serverArgs[1] as { instructions?: unknown };
  instructions = typeof options.instructions === 'string' ? options.instructions : '';
});

describe('/mcp: instructions do servidor', () => {
  it('o servidor do /mcp nasce com instructions', () => {
    expect(serverArgs[1]).toEqual(
      expect.objectContaining({ capabilities: { tools: {} }, instructions: expect.any(String) }),
    );
    expect(instructions.trim().length).toBeGreaterThan(0);
  });

  it('chegam ao cliente no initialize', async () => {
    const server = new RealMcpServer(
      serverArgs[0] as { name: string; version: string },
      serverArgs[1] as ConstructorParameters<typeof RealMcpServer>[1],
    );
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'instructions-spec', version: '0' });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    try {
      expect(client.getInstructions()).toBe(instructions);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('o essencial está nos primeiros 512 caracteres', () => {
    // O primeiro parágrafo inteiro, para nenhuma frase do essencial ficar cortada no meio.
    const head = instructions.split('\n')[0];
    expect(head.length).toBeLessThanOrEqual(512);
    expect(head).toContain('Fatia');
    // Como usar as tools principais.
    expect(head).toContain('get_today_summary');
    expect(head).toContain('log_meal');
    // E que não é conselho médico.
    expect(head).toMatch(/medical/i);
  });

  it('enxutas: a doc pede orientação geral, não repetir cada tool', () => {
    expect(instructions.length).toBeLessThanOrEqual(1500);
  });

  it('toda tool citada existe no catálogo servido', () => {
    const cited = [...instructions.matchAll(/\b([a-z]+(?:_[a-z]+)+)\b/g)].map((m) => m[1]);
    expect(cited.length).toBeGreaterThan(0);
    for (const name of cited) expect(servedToolNames).toContain(name);
  });

  it('não falam de um cliente só: o mesmo servidor serve ChatGPT e Claude', () => {
    expect(instructions).not.toMatch(/chatgpt|openai|claude|anthropic/i);
  });
});
