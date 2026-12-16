import type { DiscoveryService } from '@nestjs/core';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  MCP_TOOL_METADATA,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import type { McpMetricsService } from '../../observability/mcp-metrics.service';
import { McpToolRegistry } from '../mcp-tool.registry';
import { CREATED_AT_KEPT_IN } from '../tool-result-sanitizer';
import { registryDeTeste } from './support/catalogo-servido';
import { TOOL_RESULT_SAMPLES } from './support/tool-result-samples';

/**
 * Nenhuma resposta de tool leva ao modelo o que a revisão do diretório do ChatGPT chama de
 * desnecessário (#572): o `userId` de quem quer que seja, ids de dono, timestamps técnicos e
 * telemetria. Cada amostra de resultado real (`tool-result-samples.ts`) passa pelo mesmo
 * caminho do registry que o `/mcp` serve, e o texto e o `structuredContent` são varridos.
 *
 * Os ids de registro que outra tool recebe (`mealId`, `goalId`, `membershipId`…) e as datas
 * que são dado da pessoa (`eatenAt`, `loggedAt`, `date`) continuam.
 */

const SEMPRE_PROIBIDAS = new Set([
  'userId',
  'ownerId',
  'authorId',
  'updatedAt',
  'deletedAt',
  'clonedFromId',
  'fromTemplateId',
  'fromOfferId',
  'fromSessionId',
  'searchName',
  'logtoSub',
  'traceId',
  'spanId',
]);

function proibida(tool: string, chave: string): boolean {
  if (SEMPRE_PROIBIDAS.has(chave)) return true;
  // O id de alguém: `createdByUserId`, `assignedByUserId`…
  if (/UserId$/.test(chave)) return true;
  return chave === 'createdAt' && !CREATED_AT_KEPT_IN.has(tool);
}

/** Os caminhos das chaves proibidas, em qualquer profundidade. */
function achados(tool: string, valor: unknown, caminho = '$'): string[] {
  if (Array.isArray(valor)) return valor.flatMap((v, i) => achados(tool, v, `${caminho}[${i}]`));
  if (valor === null || typeof valor !== 'object') return [];
  return Object.entries(valor).flatMap(([chave, v]) => [
    ...(proibida(tool, chave) ? [`${caminho}.${chave}`] : []),
    ...achados(tool, v, `${caminho}.${chave}`),
  ]);
}

type Handler = (input: unknown) => Promise<{
  content: Array<{ text: string }>;
  structuredContent?: Record<string, unknown>;
}>;

/** A tool de verdade, devolvendo a amostra, servida pelo registry de verdade. */
function servir(tool: McpToolDef, resultado: unknown, ctx: Partial<McpToolContext> = {}): Handler {
  const dublê = Object.create(tool, {
    execute: { value: async () => structuredClone(resultado) },
  }) as McpToolDef;
  class Marcada {}
  Reflect.defineMetadata(MCP_TOOL_METADATA, true, Marcada);
  const discovery = {
    getProviders: () => [{ metatype: Marcada, instance: dublê }],
  } as unknown as DiscoveryService;
  const metrics = { record: () => undefined } as unknown as McpMetricsService;
  const registry = new McpToolRegistry(discovery, metrics);
  registry.onModuleInit();
  const handlers = new Map<string, Handler>();
  const server = {
    registerTool: (nome: string, _meta: unknown, handler: Handler) => handlers.set(nome, handler),
  } as unknown as McpServer;
  registry.bindAll(server, { userId: 'u1', timezone: 'America/Sao_Paulo', ...ctx });
  return handlers.get(tool.name)!;
}

const registry = registryDeTeste();
const amostras = Object.entries(TOOL_RESULT_SAMPLES).sort(([a], [b]) => a.localeCompare(b));

describe('respostas das tools sem campos internos (#572)', () => {
  it('as amostras cobrem as tools de leitura do chat', () => {
    expect(amostras.length).toBeGreaterThan(50);
  });

  it.each(amostras)('%s: o texto que o modelo lê', async (nome, amostra) => {
    const tool = registry.buscar(nome);
    expect(tool).toBeDefined();

    const resposta = await servir(tool!, amostra.result)(amostra.input);
    const lido: unknown = JSON.parse(resposta.content[0].text);

    expect(achados(nome, lido)).toEqual([]);
  });

  it.each(amostras)('%s: o structuredContent do cartão', async (nome, amostra) => {
    const resposta = await servir(registry.buscar(nome)!, amostra.result)(amostra.input);
    expect(achados(nome, resposta.structuredContent ?? null)).toEqual([]);
  });

  it('as amostras ainda trazem os campos proibidos, senão o guarda não prova nada', () => {
    const crus = amostras.flatMap(([nome, a]) => achados(nome, a.result));
    expect(crus.some((c) => c.endsWith('.userId'))).toBe(true);
    expect(crus.some((c) => c.endsWith('.updatedAt'))).toBe(true);
    expect(crus.some((c) => c.endsWith('.createdByUserId'))).toBe(true);
  });

  it('ficam os ids que outra tool recebe e as datas que são dado da pessoa', async () => {
    const refeicao = JSON.parse(
      (await servir(registry.buscar('get_meal')!, TOOL_RESULT_SAMPLES.get_meal!.result)({}))
        .content[0].text,
    ) as Record<string, unknown> & { items: Array<Record<string, unknown>> };
    expect(refeicao).toMatchObject({ id: 'm1', eatenAt: '2026-11-16T15:30:00.000Z' });
    expect(refeicao.items[0]).toMatchObject({ mealId: 'm1', foodId: 10 });

    const alunos = JSON.parse(
      (
        await servir(
          registry.buscar('list_my_students')!,
          TOOL_RESULT_SAMPLES.list_my_students!.result,
        )({})
      ).content[0].text,
    ) as Array<Record<string, unknown>>;
    expect(alunos[0]).toHaveProperty('membershipId');

    const posts = JSON.parse(
      (
        await servir(
          registry.buscar('list_group_posts')!,
          TOOL_RESULT_SAMPLES.list_group_posts!.result,
        )({ groupId: 'gr1' })
      ).content[0].text,
    ) as { posts: Array<Record<string, unknown>> };
    expect(posts.posts[0]).toHaveProperty('createdAt', '2026-11-16T09:00:00.000Z');
  });

  describe('get_me', () => {
    const amostra = TOOL_RESULT_SAMPLES.get_me!;
    const ler = async (ctx: Partial<McpToolContext>) =>
      JSON.parse(
        (await servir(registry.buscar('get_me')!, amostra.result, ctx)({})).content[0].text,
      ) as Record<string, unknown>;

    it('não ecoa o id da conta nem o estado interno do onboarding', async () => {
      const eu = await ler({});
      expect(eu).not.toHaveProperty('id');
      expect(eu).not.toHaveProperty('onboardingStep');
      expect(eu).not.toHaveProperty('onboardedAt');
      expect(eu).toMatchObject({ name: 'Pessoa Teste', timezone: 'America/Sao_Paulo' });
    });

    it('devolve o id só a quem o pede como dono da conversa (o agente hospedado)', async () => {
      expect(await ler({ revealOwnerId: true })).toHaveProperty('id', 'u1');
    });
  });
});
