import type { DiscoveryService } from '@nestjs/core';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  MCP_TOOL_METADATA,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import type { McpMetricsService } from '../../observability/mcp-metrics.service';
import { McpToolRegistry } from '../mcp-tool.registry';
import { CREATED_AT_KEPT_IN, isGoal, UPDATED_AT_KEPT_IN } from '../tool-result-sanitizer';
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

const ALWAYS_FORBIDDEN = new Set([
  'userId',
  'ownerId',
  'authorId',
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

function isForbidden(tool: string, key: string, holder: object): boolean {
  if (ALWAYS_FORBIDDEN.has(key)) return true;
  // O id de alguém: `createdByUserId`, `assignedByUserId`…
  if (/UserId$/.test(key)) return true;
  if (key === 'updatedAt') return !UPDATED_AT_KEPT_IN.has(tool);
  return key === 'createdAt' && !CREATED_AT_KEPT_IN.has(tool) && !isGoal(holder);
}

/** Os caminhos das chaves proibidas, em qualquer profundidade. */
function findings(tool: string, value: unknown, path = '$'): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => findings(tool, v, `${path}[${i}]`));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) => [
    ...(isForbidden(tool, key, value) ? [`${path}.${key}`] : []),
    ...findings(tool, v, `${path}.${key}`),
  ]);
}

type Handler = (input: unknown) => Promise<{
  content: Array<{ text: string }>;
  structuredContent?: Record<string, unknown>;
}>;

/** A tool de verdade, devolvendo a amostra, servida pelo registry de verdade. */
function serve(tool: McpToolDef, result: unknown, ctx: Partial<McpToolContext> = {}): Handler {
  const stub = Object.create(tool, {
    execute: { value: async () => structuredClone(result) },
  }) as McpToolDef;
  class Tagged {}
  Reflect.defineMetadata(MCP_TOOL_METADATA, true, Tagged);
  const discovery = {
    getProviders: () => [{ metatype: Tagged, instance: stub }],
  } as unknown as DiscoveryService;
  const metrics = { record: () => undefined } as unknown as McpMetricsService;
  const registry = new McpToolRegistry(discovery, metrics);
  registry.onModuleInit();
  const handlers = new Map<string, Handler>();
  const server = {
    registerTool: (name: string, _meta: unknown, handler: Handler) => handlers.set(name, handler),
  } as unknown as McpServer;
  registry.bindAll(server, { userId: 'u1', timezone: 'America/Sao_Paulo', ...ctx });
  return handlers.get(tool.name)!;
}

const registry = registryDeTeste();
const samples = Object.entries(TOOL_RESULT_SAMPLES).sort(([a], [b]) => a.localeCompare(b));

/** O texto que o modelo lê, já parseado. */
async function modelText(name: string, ctx: Partial<McpToolContext> = {}): Promise<unknown> {
  const sample = TOOL_RESULT_SAMPLES[name]!;
  const response = await serve(registry.buscar(name)!, sample.result, ctx)(sample.input);
  return JSON.parse(response.content[0].text) as unknown;
}

describe('respostas das tools sem campos internos (#572)', () => {
  it('as amostras cobrem as tools de leitura do chat', () => {
    expect(samples.length).toBeGreaterThan(50);
  });

  it.each(samples)('%s: o texto que o modelo lê', async (name) => {
    expect(registry.buscar(name)).toBeDefined();
    expect(findings(name, await modelText(name))).toEqual([]);
  });

  it.each(samples)('%s: o structuredContent do cartão', async (name, sample) => {
    const response = await serve(registry.buscar(name)!, sample.result)(sample.input);
    expect(findings(name, response.structuredContent ?? null)).toEqual([]);
  });

  it('as amostras ainda trazem os campos proibidos, senão o guarda não prova nada', () => {
    const raw = samples.flatMap(([name, s]) => findings(name, s.result));
    expect(raw.some((p) => p.endsWith('.userId'))).toBe(true);
    expect(raw.some((p) => p.endsWith('.updatedAt'))).toBe(true);
    expect(raw.some((p) => p.endsWith('.createdByUserId'))).toBe(true);
  });

  it('ficam os ids que outra tool recebe e as datas que são dado da pessoa', async () => {
    const meal = (await modelText('get_meal')) as Record<string, unknown> & {
      items: Array<Record<string, unknown>>;
    };
    expect(meal).toMatchObject({ id: 'm1', eatenAt: '2026-11-16T15:30:00.000Z' });
    expect(meal.items[0]).toMatchObject({ mealId: 'm1', foodId: 10 });

    const students = (await modelText('list_my_students')) as Array<Record<string, unknown>>;
    expect(students[0]).toHaveProperty('membershipId');

    const feed = (await modelText('list_group_posts')) as { posts: Array<Record<string, unknown>> };
    expect(feed.posts[0]).toHaveProperty('createdAt', '2026-11-16T09:00:00.000Z');

    const goals = (await modelText('list_goals')) as Array<Record<string, unknown>>;
    expect(goals[0]).toHaveProperty('createdAt');
  });

  it('quem criou o registro vira `custom`/`mine`, comparado a quem pergunta (revisão do #579)', async () => {
    const foods = (await modelText('list_my_foods')) as { items?: unknown } | unknown[];
    const text = JSON.stringify(foods);
    // A amostra do alimento próprio foi criada por `u1`, a pessoa do contexto.
    expect(text).toContain('"custom":true');
    expect(text).toContain('"mine":true');

    const exercises = (await modelText('search_exercise')) as Array<Record<string, unknown>>;
    expect(exercises[0]).toMatchObject({ custom: false, mine: false });
  });

  describe('get_me', () => {
    const readMe = async (ctx: Partial<McpToolContext>) =>
      (await modelText('get_me', ctx)) as Record<string, unknown>;

    it('não ecoa o id da conta nem o estado interno do onboarding', async () => {
      const me = await readMe({});
      expect(me).not.toHaveProperty('id');
      expect(me).not.toHaveProperty('onboardingStep');
      expect(me).not.toHaveProperty('onboardedAt');
      expect(me).toMatchObject({ name: 'Pessoa Teste', timezone: 'America/Sao_Paulo' });
    });

    it('devolve o id só a quem o pede como dono da conversa (o agente hospedado)', async () => {
      expect(await readMe({ revealOwnerId: true })).toHaveProperty('id', 'u1');
    });
  });
});
