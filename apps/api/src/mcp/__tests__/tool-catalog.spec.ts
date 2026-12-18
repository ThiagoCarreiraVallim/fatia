import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AUTO_UNDO } from '../../chat/auto-write/undo-specs';
import { autoEligible } from '../../chat/auto-write/auto-write.service';
import { join, resolve } from 'node:path';
import { z, type ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  CHAT_CARD_FORMATS,
  MCP_TOOL_METADATA,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { INTENT_TOOLS } from '../intent/intent-surface';
import {
  CLOSED_WORLD_SOCIAL_WRITES,
  hintJustifications,
  OPEN_WORLD_TOOLS,
  OVERWRITING_TOOLS,
  wireAnnotations,
} from '../tool-hints';
import { servidaNa } from '../intent/superficie';
import { catalogoServido, type ToolServida } from './support/catalogo-servido';

/**
 * Guarda do catálogo de tools MCP (issue #94).
 *
 * O catálogo em `docs/MCP.md` divergiu silenciosamente do código: 84 tools
 * registradas contra ~52 documentadas, além de 3 seções órfãs apontando para
 * tools renomeadas. Este spec transforma a reconciliação num invariante — se
 * alguém adiciona, renomeia ou remove uma tool sem tocar na doc, o CI acusa.
 *
 * A descoberta é feita pelo filesystem em vez do `DiscoveryService` do Nest de
 * propósito: instanciar as classes direto dispensa subir o container de DI (e o
 * banco), e ainda assim lê `name`/`description`/`inputSchema` do código real,
 * não de uma lista mantida à mão.
 */

const API_SRC = resolve(__dirname, '../..');
const REPO_ROOT = resolve(__dirname, '../../../../..');
const MCP_DOC = resolve(REPO_ROOT, 'docs/MCP.md');

/**
 * Docs que afirmam o total de tools em texto corrido (issue #36).
 *
 * Os casos abaixo já impedem tool sem seção e seção sem tool, mas nenhum olhava
 * o **número** escrito na prosa — e ele derivou: o `ARCHITECTURE.md` afirmava
 * "~52 tools" com 87 registradas no código e 87 escritas no `MCP.md`, e ninguém
 * notou porque a doc que o teste lia estava certa. Quem lê acredita no número;
 * não conta as seções.
 */
const TOOL_COUNT_DOCS = [
  'README.md',
  'docs/MCP.md',
  'docs/ARCHITECTURE.md',
  'docs/MCP_TOOL_SURFACE.md',
  'docs/SUBMISSION_CHECKLIST.md',
  'docs/CHATGPT_SUBMISSION_CHECKLIST.md',
  // A landing pública também afirma o total, e em "ações" — a palavra que o usuário entende. Ficou
  // de fora do guarda por causa do sinônimo e derivou: dizia 87 com 88 registradas. É o número que
  // mais gente lê, porque é o único que está fora do repositório.
  'apps/site/src/pages/claude-connect.astro',
] as const;

/**
 * `87 tools`, `**87 tools**`, `**87** tools`, `87 ferramentas`, `87 ações`.
 *
 * O negrito e o sinônimo entram no padrão porque a versão anterior
 * (`/(\d+) tools\b/`) passava verde sobre `**52** tools`: o `**` entre o número e
 * o substantivo quebrava o casamento, e "não achei" é indistinguível de "está
 * certo". Um guarda que só pega a grafia que o autor usou hoje não é guarda.
 *
 * `ações` entrou pelo mesmo motivo, e o custo de não ter entrado antes está
 * medido: a landing dizia "São 87 ações disponíveis ao Claude" com 88
 * registradas, e nada acusou — o guarda só conhecia a palavra do desenvolvedor.
 */
const TOOL_COUNT_PATTERN = /\*{0,2}(\d+)\*{0,2}\s+(?:tools|ferramentas|ações)\b/g;

/**
 * Recortes: "N tools" que legitimamente NÃO é o total do catálogo.
 *
 * Em vez de isentar o número — isenção não envelhece junto com o código —, cada
 * recorte declara de onde sai a conta, e ela é conferida contra as tools
 * carregadas. Contagem parcial apodrece igual à total.
 */
const TOOL_COUNT_SLICES: ReadonlyArray<{ file: string; text: string; count: () => number }> = [
  {
    file: 'README.md',
    text: '(**B**, hoje 47 tools',
    // O catálogo do braço B do eval da fronteira: as de intenção mais as de entidade que a
    // superfície de intenção serve iguais.
    count: () =>
      INTENT_TOOLS.length + tools.filter(({ tool }) => servidaNa(tool, 'intencao')).length,
  },
  {
    file: 'docs/SUBMISSION_CHECKLIST.md',
    text: '`delete_*` (19 tools)',
    count: () => tools.filter(({ tool }) => tool.name.startsWith('delete_')).length,
  },
  {
    file: 'docs/MCP_TOOL_SURFACE.md',
    // Contagem do domínio Sharing, que fica fora do MCP na parte administrativa
    // (#154). Declarada como recorte, e não isenta: se uma tool de grupo nascer
    // ou morrer, a frase que explica a decisão tem de acompanhar.
    text: 'entra com **36 tools**',
    count: () => tools.filter(({ file }) => file.includes('/sharing/mcp/')).length,
  },
  {
    file: 'docs/MCP_TOOL_SURFACE.md',
    text: '**0** tools com inferência hospedada',
    // O zero é a afirmação inteira daquela seção (#165). Isento do total, mas
    // conferido contra o código: no dia em que uma tool for classificada como
    // paga pela Fatia, a doc que diz "nenhuma" tem de cair junto.
    count: () => tools.filter(({ tool }) => tool.hostedInference).length,
  },
  {
    file: 'docs/MCP_TOOL_SURFACE.md',
    text: '97 tools de escrita',
    // As de escrita que ganharam exemplo na #111 — `delete_my_account` é isenta,
    // e é por isso que o número não é o total de tools de escrita.
    count: () =>
      tools.filter(
        ({ tool }) =>
          tool.annotations?.readOnlyHint === false && extractExamples(tool.description).length > 0,
      ).length,
  },
];

/**
 * O que a IA do chat hospedado nunca faz, nem com cartão de confirmação (#481): as tools
 * RESTRICTED, que o modelo nem vê (`chat/tool_policy.py`). O resto da escrita é confirmável.
 *
 * A pergunta que separa é "isto pode causar dano à pessoa?", e não "isto tem volta?": apagar
 * uma refeição tem cartão; excluir a conta, expor dado, consentir e bloquear não. Quem pede
 * uma destas no chat recebe o botão que abre a tela do app (`appOnly`).
 */
const NUNCA_PELA_IA: Record<string, readonly string[]> = {
  'excluir a conta': ['delete_my_account'],
  // Mudam QUEM vê a saúde de quem, e revogar não desfaz: quem leu, leu. Revogar e sair de uma
  // comunidade também ficam: são decisões de consentimento, que a pessoa toma na tela.
  // `stop_sharing` e `share_my_data` saíram do braço B (#568 e revisão do #582): as pernas delas,
  // `revoke_data_sharing` e `grant_data_sharing`, ficaram destrutivas, e destrutiva não se redesenha.
  'compartilhar dados e consentir': [
    'accept_group_invite',
    'grant_data_sharing',
    'join_group',
    'leave_group',
    'revoke_data_sharing',
    'set_group_sharing',
  ],
  // Um link que abre sem login, com TODOS os dados da conta, inclusive as conversas.
  'exportar os dados': ['export_my_data'],
  bloquear: ['block_user', 'unblock_user'],
  // Não são nutrição nem treino: a #481 não as liberou, e liberar é outra decisão.
  'fora da #481': ['delete_goal', 'delete_habit', 'delete_reminder'],
};

/** Onde moram as tools de nutrição, treino e progresso (água, peso, passos). */
const DOMINIOS_QUE_A_IA_APAGA = /[\\/](nutrition|workout|progress)[\\/]mcp[\\/]/;

/**
 * Onde apagar pode ter cartão: os domínios da #481 e as memórias do assistente. `forget_memory`
 * já era confirmável e apagava; a #568 só a marcou destrutiva, e o cartão nomeia a memória.
 */
const APAGA_COM_CARTAO = /[\\/](nutrition|workout|progress|chat[\\/]memory)[\\/]mcp[\\/]/;

/** Escrita desses domínios que não é registro da pessoa: não entra no modo por categoria. */
const SEM_CATEGORIA_DE_PROPOSITO = new Set(['refresh_achievements']);

/** `verb_noun` em snake_case, conforme a convenção da §Catálogo de `docs/MCP.md`. */
const TOOL_NAME_PATTERN = /^[a-z]+(_[a-z]+)+$/;

/** `68,4 k` — como as docs escrevem tamanho de catálogo. */
const emK = (n: number) => `${(n / 1000).toFixed(1).replace('.', ',')} k`;

/** `4.074` — milhar com ponto, como as docs escrevem contagem de caracteres. */
const emMilhar = (n: number) => n.toLocaleString('pt-BR');

function findToolFiles(): string[] {
  return readdirSync(API_SRC, { recursive: true, encoding: 'utf8' })
    .filter((entry) => entry.endsWith('.tool.ts'))
    .map((entry) => join(API_SRC, entry))
    .sort();
}

/**
 * Instancia a tool sem resolver as dependências. Os construtores das tools só
 * fazem atribuição de campo — `name`, `description` e `inputSchema` não tocam os
 * services, então um instance com deps vazias basta para inspecionar o contrato.
 */
function loadTools(): Array<{ file: string; tool: McpToolDef }> {
  const loaded: Array<{ file: string; tool: McpToolDef }> = [];

  for (const file of findToolFiles()) {
    // Require dinâmico: o caminho vem da varredura do filesystem, então não há
    // como declarar esses imports estaticamente.

    const mod = require(file) as Record<string, unknown>;

    for (const exported of Object.values(mod)) {
      if (typeof exported !== 'function') continue;
      if (!Reflect.getMetadata(MCP_TOOL_METADATA, exported)) continue;

      const Ctor = exported as new (...args: never[]) => McpToolDef;
      const arity = Ctor.length;
      const deps = Array.from({ length: arity }, () => undefined) as never[];
      loaded.push({ file, tool: new Ctor(...deps) });
    }
  }

  return loaded;
}

/**
 * Formato do exemplo de invocação, fixado na §Convenções de `docs/MCP.md`:
 * `Exemplo: {json}` no fim da description, com rótulo opcional entre parênteses
 * quando a tool aceita mais de uma forma de chamada (`log_set` força × cardio).
 */
const EXAMPLE_PREFIX = /Exemplo(?: \([^)]*\))?: (?=\{)/g;

/**
 * Recorta o JSON de cada exemplo contando chaves balanceadas a partir do `{`
 * que segue o prefixo. Um `/Exemplo: (\{.*\})/` erraria nos dois casos que
 * existem hoje: description com dois exemplos e exemplo com objeto aninhado.
 * As aspas são acompanhadas porque `}` dentro de string não fecha nada.
 */
function extractExampleSpans(description: string): Array<{ json: string; full: string }> {
  const found: Array<{ json: string; full: string }> = [];

  for (const match of description.matchAll(EXAMPLE_PREFIX)) {
    if (match.index === undefined) continue;
    const start = match.index + match[0].length;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < description.length; i++) {
      const char = description[i];
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = !inString;
      } else if (!inString && char === '{') {
        depth++;
      } else if (!inString && char === '}') {
        depth--;
        if (depth === 0) {
          // `json` é o que valida contra o schema; `full` inclui o rótulo
          // `Exemplo: `, que é o que de fato pesa no catálogo servido.
          found.push({
            json: description.slice(start, i + 1),
            full: description.slice(match.index, i + 1),
          });
          break;
        }
      }
    }
  }

  return found;
}

function extractExamples(description: string): string[] {
  return extractExampleSpans(description).map((span) => span.json);
}

/**
 * Tipos folha: não embrulham outro schema, então não há objeto escondido dentro
 * e devolvê-los intactos não desliga checagem nenhuma.
 */
const LEAF_SCHEMAS: ReadonlyArray<abstract new (...args: never[]) => unknown> = [
  z.ZodString,
  z.ZodNumber,
  z.ZodBoolean,
  z.ZodBigInt,
  z.ZodDate,
  z.ZodEnum,
  z.ZodNativeEnum,
  z.ZodLiteral,
];

/**
 * Cópia do schema com `.strict()` recursivo. O `.strict()` do Zod é raso, e o
 * campo renomeado dentro de `items[]` do `log_meal` é justamente o caso em que
 * o exemplo apodrece sem ninguém notar. Remontar o array perde restrições como
 * `.min(1)` — por isso esta cópia serve só para achar chave desconhecida, e o
 * parse do contrato completo continua sendo feito no schema original.
 *
 * **Container não previsto vira erro, nunca `return schema`.** Devolver o
 * schema intocado deixaria a checagem de chave desligada sem nenhum sinal: um
 * `.default({})` ou `.refine()` posto num objeto aninhado bastaria para o caso
 * ficar verde sobre um exemplo mentiroso. Verificador que silencia é pior que
 * verificador nenhum — então o preço de encontrar um tipo novo é o teste
 * quebrar dizendo qual é e onde, não a checagem sumir de fininho.
 */
function deepStrict(schema: ZodTypeAny, path: string): ZodTypeAny {
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, ZodTypeAny>;
    const strictShape = Object.fromEntries(
      Object.entries(shape).map(([field, inner]) => [
        field,
        deepStrict(inner, path ? `${path}.${field}` : field),
      ]),
    );
    return z.object(strictShape).strict();
  }
  if (schema instanceof z.ZodArray) {
    return z.array(deepStrict(schema.element as ZodTypeAny, `${path}[]`));
  }
  if (schema instanceof z.ZodOptional) {
    return deepStrict(schema.unwrap() as ZodTypeAny, path).optional();
  }
  if (schema instanceof z.ZodNullable) {
    return deepStrict(schema.unwrap() as ZodTypeAny, path).nullable();
  }
  if (schema instanceof z.ZodDefault) {
    // O default some na cópia: campo com default é opcional na entrada, e o
    // valor preenchido não é o que este parse está checando.
    return deepStrict(schema.removeDefault() as ZodTypeAny, path).optional();
  }
  if (schema instanceof z.ZodEffects) {
    // `.refine()`/`.preprocess()` somem: aqui só interessa o conjunto de
    // chaves, e o schema original continua validando o resto.
    return deepStrict(schema.innerType() as ZodTypeAny, path);
  }
  if (schema instanceof z.ZodRecord) {
    // A chave do record é livre por definição (`nutrients`); o valor não é.
    return z.record(deepStrict(schema.valueSchema as ZodTypeAny, `${path}[*]`));
  }
  if (schema instanceof z.ZodUnion) {
    // A resposta de questionário (#391): texto, número ou sim/não. Cada opção passa pela mesma regra.
    const options = (schema.options as ZodTypeAny[]).map((o, i) => deepStrict(o, `${path}|${i}`));
    return z.union(options as [ZodTypeAny, ZodTypeAny, ...ZodTypeAny[]]);
  }
  if (LEAF_SCHEMAS.some((leaf) => schema instanceof leaf)) return schema;

  const typeName = (schema._def as { typeName?: string }).typeName ?? schema.constructor.name;
  throw new Error(
    `${path || '(raiz)'}: ${typeName} não é tratado por deepStrict. ` +
      'Trate o tipo ou declare-o como folha — devolvê-lo intacto desligaria a ' +
      'checagem de chave desconhecida em silêncio.',
  );
}

/**
 * Todas as tools do código, das duas superfícies do `/mcp`. As docs descrevem o catálogo de
 * entidade — o que todo cliente recebe —, e é ele que os casos de doc conferem. As invariantes
 * de catálogo valem para o que cada superfície serve (ver o `describe.each` mais abaixo): uma
 * tool de intenção sem título ou com exemplo quebrado é tão ruim para o modelo quanto uma de
 * entidade.
 */
const todas = loadTools();
const SUPERFICIES = ['entidade', 'intencao'] as const;
const tools = todas.filter(({ tool }) => servidaNa(tool, 'entidade'));
const doc = readFileSync(MCP_DOC, 'utf8');

/**
 * Tamanho do catálogo servido, medido no MESMO objeto que `McpToolRegistry.bindAll` entrega ao
 * `registerTool` — `name`, `title`, `description`, `annotations` (com o `title` repetido, como o
 * registry faz, e o `openWorldHint` da decisão central) e o JSON Schema do input.
 *
 * A medição mora aqui porque a prosa apodreceu: as docs seguiram afirmando "66,7 k caracteres"
 * depois de tools novas entrarem, e o número não tinha guarda nenhuma — só o `N tools` tinha.
 * Número medido que ninguém remede é chute com casa decimal.
 */
const payload = tools.reduce(
  (acc, { tool }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const inputSchema = zodToJsonSchema(z.object(tool.inputSchema as any) as any);
    acc.cheio += JSON.stringify({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      annotations: wireAnnotations(tool),
      inputSchema,
    }).length;
    // Denominador estreito: o que se mede quando se esquece que `title` e `annotations` também
    // vão no fio. Fica registrado para a comparação não ser refeita de cabeça.
    acc.estreito += JSON.stringify({
      name: tool.name,
      description: tool.description,
      inputSchema,
    }).length;

    const exemplos = extractExamples(tool.description);
    if (exemplos.length > 0) {
      // O custo do exemplo no fio é o trecho inteiro: o rótulo `Exemplo: ` mais o JSON.
      for (const exemplo of exemplos) acc.exemplos += exemplo.length;
      for (const rotulo of tool.description.matchAll(EXAMPLE_PREFIX)) {
        acc.exemplos += rotulo[0].length;
      }
    }
    return acc;
  },
  { cheio: 0, estreito: 0, exemplos: 0 },
);

/**
 * Afirmações de tamanho em prosa. Cada uma declara o trecho literal da doc e de onde sai o
 * número; o caso abaixo confere as duas pontas, então nem o texto some nem o número derrapa.
 */
const PAYLOAD_CLAIMS: ReadonlyArray<{ file: string; text: string; medido: () => string }> = [
  { file: 'docs/MCP.md', text: '**182,3 k caracteres**', medido: () => emK(payload.cheio) },
  { file: 'docs/MCP.md', text: '(150,3 k)', medido: () => emK(payload.estreito) },
  {
    file: 'docs/MCP.md',
    text: '**10.323 são os exemplos**',
    medido: () => emMilhar(payload.exemplos),
  },
  {
    file: 'docs/MCP_TOOL_SURFACE.md',
    text: '**182,3 k caracteres**',
    medido: () => emK(payload.cheio),
  },
  { file: 'docs/MCP_TOOL_SURFACE.md', text: 'dá 150,3 k', medido: () => emK(payload.estreito) },
  {
    file: 'docs/MCP_TOOL_SURFACE.md',
    text: '**10.323 caracteres**',
    medido: () => emMilhar(payload.exemplos),
  },
];

/** Seções `### \`tool_name\`` da doc — a fonte da verdade do que está documentado. */
const documentedSections = new Set(
  Array.from(doc.matchAll(/^### `([a-z_]+)`/gm), (match) => match[1]),
);

/** Linhas da tabela-resumo `| ... | \`tool_name\` | R |`. */
const summaryTableEntries = new Set(
  Array.from(doc.matchAll(/^\|[^|]*\|\s*`([a-z_]+)`\s*\|/gm), (match) => match[1]),
);

/**
 * Campos de input que `docs/MCP.md` descreve diferente do schema da tool hoje: nome que não
 * existe, campo que falta, ou opcional × obrigatório trocado. É dívida de documentação, não
 * comportamento — a lista só pode **encolher**: um campo novo divergente reprova, e um campo
 * corrigido também, para sair daqui no mesmo commit.
 */
const DIVERGENCIAS_CONHECIDAS_DA_DOC = [
  'create_custom_food.carbsPer100g',
  'create_custom_food.fatPer100g',
  'create_custom_food.kcalPer100g',
  'create_custom_food.proteinPer100g',
  'get_last_set_for_exercise.before',
  'get_last_set_for_exercise.beforeDate',
  'get_nutrition_history.days',
  'get_nutrition_summary.date',
  'get_personal_record.metric',
  'list_meals.from',
  'list_meals.mealType',
  'list_meals.to',
  'search_exercise.q',
  'search_exercise.query',
  'search_food.groupId',
  'search_food.q',
  'search_food.query',
  'search_food.source',
  'set_nutrition_goals.dailyStepsTarget',
  'set_nutrition_goals.dailyWaterTargetMl',
  'set_nutrition_goals.weeklyWorkouts',
  'update_custom_exercise.equipment',
  'update_custom_exercise.exerciseId',
  'update_custom_exercise.id',
  'update_custom_exercise.instructions',
  'update_custom_exercise.level',
  'update_custom_exercise.mechanic',
  'update_custom_exercise.primaryMuscles',
  'update_custom_exercise.secondaryMuscles',
  'update_custom_exercise.youtubeVideoId',
  'update_custom_exercise.youtubeVideoIdPt',
  'update_custom_food.carbsPer100g',
  'update_custom_food.fatPer100g',
  'update_custom_food.foodId',
  'update_custom_food.id',
  'update_custom_food.kcalPer100g',
  'update_custom_food.proteinPer100g',
  'update_meal.id',
  'update_meal.mealId',
  'update_set.setNumber',
  'update_workout_plan.name',
];

/**
 * Lê o bloco `**Input:**` de cada seção (`typescript`, nível de topo, dois espaços de recuo) e
 * compara com o `inputSchema`: o campo existe dos dois lados, e com a mesma opcionalidade.
 */
function divergenciasDaDoc(): string[] {
  const out: string[] = [];
  for (const { tool } of todas) {
    const secao = doc.split(/^### `/m).find((s) => s.startsWith(`${tool.name}\``));
    const bloco = secao
      ? /\*\*Input:\*\*\s*\n+```typescript\n\{\n([\s\S]*?)\n\}/.exec(secao.split(/^## /m)[0])
      : null;
    if (!bloco) continue;
    const naDoc = new Map<string, boolean>();
    for (const linha of bloco[1].split('\n')) {
      const campo = /^ {2}([a-zA-Z]+)(\??):/.exec(linha);
      if (campo) naDoc.set(campo[1], campo[2] === '?');
    }
    const shape = tool.inputSchema as unknown as Record<string, ZodTypeAny>;
    for (const [nome, opcional] of naDoc) {
      if (!shape[nome] || shape[nome].isOptional() !== opcional) out.push(`${tool.name}.${nome}`);
    }
    for (const nome of Object.keys(shape)) {
      if (!naDoc.has(nome)) out.push(`${tool.name}.${nome}`);
    }
  }
  return out.sort();
}

describe('catálogo de tools MCP', () => {
  it('descobre as tools do código', () => {
    // Sanidade: se a descoberta quebrar, os testes abaixo passariam vazios.
    expect(tools.length).toBeGreaterThan(50);
  });

  it('tem uma seção em docs/MCP.md para cada tool registrada', () => {
    const undocumented = tools
      .map(({ tool }) => tool.name)
      .filter((name) => !documentedSections.has(name))
      .sort();

    expect(undocumented).toEqual([]);
  });

  it('descreve o input de cada tool como o schema, sem divergência nova', () => {
    // O `log_meal` documentava `eatenAt` como opcional, "default agora", e o Zod, o DTO e o
    // service exigem: o Claude que lesse a doc mandaria sem e receberia INVALID_INPUT.
    expect(divergenciasDaDoc()).toEqual([...DIVERGENCIAS_CONHECIDAS_DA_DOC].sort());
  });

  it('tem uma linha na tabela-resumo para cada tool registrada', () => {
    const missingFromSummary = tools
      .map(({ tool }) => tool.name)
      .filter((name) => !summaryTableEntries.has(name))
      .sort();

    expect(missingFromSummary).toEqual([]);
  });

  it('cita o total real de tools em toda doc que afirma um total', () => {
    // Toda ocorrência é conferida, não só a primeira: `MCP.md` cita o total
    // duas vezes (custo de contexto e cabeçalho do catálogo) e nada garante que
    // um `sed` acerte as duas. O `expect` compara a lista inteira de uma vez
    // para que a falha diga QUAL arquivo, QUAL linha e QUAL número está errado.
    //
    // A regra é deliberadamente rígida: qualquer "N tools" nesses arquivos tem
    // de ser o total. Se um dia fizer sentido escrever um recorte ("23 tools de
    // nutrição"), este caso quebra — e a exceção entra aqui de propósito, em vez
    // de o total apodrecer no meio de contagens parciais sem ninguém notar.
    const wrong: string[] = [];
    const filesWithCount: string[] = [];

    for (const relative of TOOL_COUNT_DOCS) {
      const lines = readFileSync(resolve(REPO_ROOT, relative), 'utf8').split('\n');

      lines.forEach((line, index) => {
        for (const match of line.matchAll(TOOL_COUNT_PATTERN)) {
          const slice = TOOL_COUNT_SLICES.find(
            (candidate) =>
              candidate.file === relative &&
              line.includes(candidate.text) &&
              candidate.text.includes(match[0]),
          );

          // Só o total conta para a guarda do silêncio abaixo: um arquivo que
          // ficasse só com o recorte não estaria mais afirmando o total.
          if (!slice) filesWithCount.push(relative);

          const expected = slice ? slice.count() : tools.length;
          if (Number(match[1]) !== expected) {
            wrong.push(`${relative}:${index + 1} diz ${match[1]}, são ${expected}`);
          }
        }
      });
    }

    expect(wrong.sort()).toEqual([]);

    // Recorte que sumiu da doc vira permissão silenciosa para o próximo número
    // parcial que aparecer com a mesma grafia.
    const staleSlices = TOOL_COUNT_SLICES.filter(
      (slice) => !readFileSync(resolve(REPO_ROOT, slice.file), 'utf8').includes(slice.text),
    ).map((slice) => `${slice.file}: recorte "${slice.text}" não existe mais`);

    expect(staleSlices.sort()).toEqual([]);

    // Sem isto, apagar a frase (ou mudar "tools" para "ferramentas") deixaria o
    // caso verde por não achar nada — o mesmo verde de quando está tudo certo.
    const silent = TOOL_COUNT_DOCS.filter((relative) => !filesWithCount.includes(relative));
    expect(silent).toEqual([]);
  });

  it('cita o tamanho real do payload em toda doc que afirma um tamanho', () => {
    // Irmão do caso do `N tools`, e pelo mesmo motivo: quem lê acredita no número. A diferença
    // é que este aqui não existia, e por isso o "66,7 k caracteres" sobreviveu a duas tools
    // novas — medido de verdade um dia, e falso desde então.
    const errados: string[] = [];

    for (const claim of PAYLOAD_CLAIMS) {
      const conteudo = readFileSync(resolve(REPO_ROOT, claim.file), 'utf8');

      // O texto tem de continuar na doc: afirmação apagada vira número sem guarda de novo.
      if (!conteudo.includes(claim.text)) {
        errados.push(`${claim.file}: sumiu o trecho "${claim.text}"`);
        continue;
      }
      // E o número dentro dele tem de ser o medido agora.
      if (!claim.text.includes(claim.medido())) {
        errados.push(`${claim.file}: "${claim.text}" não bate com o medido (${claim.medido()})`);
      }
    }

    expect(errados.sort()).toEqual([]);
  });

  it('não deixa NENHUM tamanho em k caracteres fora da medição, nas docs que afirmam um', () => {
    // O `PAYLOAD_CLAIMS` acima procura a *presença* de um trecho literal. Isso
    // deixa passar o vizinho: um merge duplicou o parágrafo do custo em
    // `MCP.md` e `MCP_TOOL_SURFACE.md`, a cópia velha ficou afirmando 72,9 k
    // para o MESMO catálogo, e o guarda passou verde porque a cópia nova, com
    // 78,4 k, continuava lá. Duas medições contraditórias na mesma página, uma
    // delas conferida.
    //
    // Aqui a varredura é ao contrário: TODA ocorrência de "N,N k" nessas docs
    // tem de ser um dos dois números medidos agora. Número novo em prosa nova
    // só entra somando uma claim, que é exatamente o objetivo.
    const medidos = new Set([emK(payload.cheio), emK(payload.estreito)]);
    const arquivos = [...new Set(PAYLOAD_CLAIMS.map((c) => c.file))];
    const forasteiros: string[] = [];

    for (const arquivo of arquivos) {
      const conteudo = readFileSync(resolve(REPO_ROOT, arquivo), 'utf8');
      for (const achado of conteudo.matchAll(/(\d+,\d+ k)(?= caracteres| e subestima)/g)) {
        if (!medidos.has(achado[1])) forasteiros.push(`${arquivo}: "${achado[1]}"`);
      }
    }

    // Sanidade do próprio caso: se o regex parar de casar, o vazio acima seria
    // o mesmo verde de "está tudo certo".
    expect(arquivos.length).toBeGreaterThan(0);
    expect(forasteiros.sort()).toEqual([]);
  });

  it('cita o custo real dos exemplos em docs/MCP_TOOL_SURFACE.md', () => {
    // O número de tools já era conferido; o de CARACTERES não era, e apodreceu:
    // a doc afirmava "4.110 caracteres … média de 91 por tool", medido na #111
    // com 45 tools. Além de estagnado, era internamente incoerente — 4.110/47 dá
    // 87, nunca 91. Quem lê um custo de contexto acredita no número.
    // O total vem de `payload.exemplos`, e não de uma segunda soma feita aqui.
    //
    // Até o rebase da #155 este caso somava `span.full.length` por conta própria, e o resultado
    // divergia do que o `PAYLOAD_CLAIMS` media — 4.336 contra 4.499, para o mesmo número
    // publicado na mesma doc. Duas contas para a mesma afirmação é o defeito que estes guardas
    // existem para impedir: qual das duas está na doc vira sorte, e a outra só aparece quando um
    // merge põe as duas frente a frente. Agora há uma medição só; a média é derivada dela.
    const comExemplo = tools.filter(
      ({ tool }) => extractExampleSpans(tool.description).length > 0,
    ).length;

    const caracteres = payload.exemplos;
    const media = Math.round(caracteres / comExemplo);

    const doc = readFileSync(resolve(REPO_ROOT, 'docs/MCP_TOOL_SURFACE.md'), 'utf8');
    const afirmado = doc.match(/\*\*([\d.]+) caracteres\*\*/);
    const afirmadaMedia = doc.match(/média de \*\*(\d+)\*\* caracteres por tool/);

    // Frase que some é o mesmo verde de frase certa: sem estas duas linhas,
    // apagar o custo da doc deixaria o caso passando.
    expect([afirmado, afirmadaMedia].map((m) => m !== null)).toEqual([true, true]);

    expect([Number(afirmado![1].replace(/\./g, '')), Number(afirmadaMedia![1])]).toEqual([
      caracteres,
      media,
    ]);
  });

  it('não tem seções órfãs em docs/MCP.md', () => {
    const registered = new Set(tools.map(({ tool }) => tool.name));
    const orphans = [...documentedSections].filter((name) => !registered.has(name)).sort();

    expect(orphans).toEqual([]);
  });
});

describe.each(SUPERFICIES)('catálogo servido na superfície %s', (superficie) => {
  /** O que o `/mcp` serve com `x-fatia-superficie: <superficie>` — ver `servidaNa`. */
  const tools = todas.filter(({ tool }) => servidaNa(tool, superficie));

  it('serve as tools da própria superfície e não outra', () => {
    expect(tools.length).toBeGreaterThan(30);
    const intrusas = tools
      .filter(({ tool }) => superficie === 'entidade' && tool.surface === 'intencao')
      .map(({ tool }) => tool.name);
    expect(intrusas).toEqual([]);
  });

  it('não tem nomes duplicados', () => {
    const names = tools.map(({ tool }) => tool.name);
    const duplicates = names.filter((name, i) => names.indexOf(name) !== i);
    expect(duplicates).toEqual([]);
  });

  it('segue a convenção verb_noun em todos os nomes', () => {
    const offenders = tools
      .filter(({ tool }) => !TOOL_NAME_PATTERN.test(tool.name))
      .map(({ tool }) => tool.name);
    expect(offenders).toEqual([]);
  });

  it('tem descrição em toda tool', () => {
    const missing = tools
      .filter(({ tool }) => !tool.description || tool.description.trim().length < 20)
      .map(({ tool }) => tool.name)
      .sort();

    expect(missing).toEqual([]);
  });

  it('tem descrição em todo campo de input', () => {
    const missing: string[] = [];

    for (const { tool } of tools) {
      for (const [field, schema] of Object.entries(tool.inputSchema)) {
        const description = (schema as ZodTypeAny).description;
        if (!description || description.trim().length === 0) {
          missing.push(`${tool.name}.${field}`);
        }
      }
    }

    expect(missing.sort()).toEqual([]);
  });

  // --- Anotações MCP (issue #169) ---
  //
  // Requisito 2 da submissão ao diretório: toda tool precisa de `title` e do
  // hint aplicável. O passo "Tools" do portal recusa quem não tem, e são 87
  // tools — a chance de alguém adicionar a 88ª sem anotar é alta.

  it('tem title legível em toda tool', () => {
    const missing = tools
      .filter(({ tool }) => !tool.title || tool.title.trim().length < 3)
      .map(({ tool }) => tool.name)
      .sort();

    expect(missing).toEqual([]);
  });

  it('não repete o name como title', () => {
    // `delete_set` como título de exibição não ajuda ninguém — é o que o
    // catálogo já mostra. O title existe para ser lido por humano.
    const lazy = tools
      .filter(({ tool }) => tool.title?.trim().toLowerCase() === tool.name.replace(/_/g, ' '))
      .map(({ tool }) => tool.name)
      .sort();

    expect(lazy).toEqual([]);
  });

  it('não emite $ref no JSON Schema de nenhuma tool', () => {
    // Reusar a MESMA instância de schema Zod em dois campos do mesmo input faz o
    // conversor deduplicar por identidade e emitir `$ref` no segundo:
    //
    //   primaryMuscles:   { type: 'array', items: {...} }
    //   secondaryMuscles: { $ref: '#/properties/primaryMuscles' }
    //
    // É JSON Schema válido, mas cliente que não resolve `$ref` — o portal de
    // submissão do diretório, entre outros — enxerga o campo SEM TIPO. A
    // correção é usar fábrica em vez de constante compartilhada.
    const offenders: string[] = [];

    for (const { tool } of tools) {
      // Cast localizado: `z.object` sobre o shape genérico estoura a
      // instanciação de tipos (TS2589), mesmo motivo do cast em
      // `mcp-tool.registry.ts`. Aqui só interessa a forma serializada.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const object = z.object(tool.inputSchema as any) as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const schema = zodToJsonSchema(object, { $refStrategy: 'root' }) as any;
      if (JSON.stringify(schema).includes('$ref')) offenders.push(tool.name);
    }

    expect(offenders.sort()).toEqual([]);
  });

  it('não emite pattern com escape de propriedade Unicode (\\p{…}) em nenhuma tool', () => {
    // `\p{L}` é regex de JavaScript com a flag `u`, e o JSON Schema não carrega a flag: o
    // provedor que compila o `pattern` com outro motor recusa a requisição inteira. A Xiaomi,
    // a Novita e a GMICloud respondem 400 a qualquer chamada com uma tool dessas, antes de o
    // modelo ler uma palavra. A validação continua no servidor, por `refine`, que não vira
    // `pattern` no schema.
    const offenders: string[] = [];

    for (const { tool } of tools) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const object = z.object(tool.inputSchema as any) as any;
      const schema = JSON.stringify(zodToJsonSchema(object, { $refStrategy: 'root' }));
      if (/\\\\[pP]\{/.test(schema)) offenders.push(tool.name);
    }

    expect(offenders.sort()).toEqual([]);
  });

  it('declara o hint coerente com o prefixo do nome', () => {
    // `suggest_` só calcula e `find_` só procura: devolve uma proposta e não grava nada.
    // `export_` saiu na #481: exportar cria um link que abre sem login com todos os dados, e
    // isso não é leitura para o chat (ver `NUNCA_PELA_IA`). `compare_` (#383) só põe duas
    // avaliações da própria pessoa lado a lado.
    const READ = /^(get|list|search|explain|suggest|find|compare)_/;
    const DESTRUCTIVE = /^delete_/;
    // Desfaz o vínculo e perde séries/reps configuradas naquele exercício.
    //
    // `leave_group` entra pelo mesmo critério: sair revoga todo `ProfessionalLink`
    // daquele grupo com `revokedAt` datado, e revogação não se desfaz — voltar
    // exige pedir entrada de novo e consentir a cada profissional outra vez.
    // Confirmar antes é o comportamento certo (#154).
    //
    // Pelo critério do diretório do ChatGPT (#568): "deletion, overwriting, cancellation, access
    // revocation", e "being able to undo an action does not, by itself, justify setting
    // destructiveHint to false". `forget_memory` apaga a memória do banco (não é `delete_*`, mas
    // apaga); `revoke_data_sharing` revoga o acesso de um profissional; `set_group_sharing`
    // substitui as autorizações da equipe e, com `scopes: []`, revoga todas; `block_user` tira da
    // outra pessoa o acesso ao que o usuário publica.
    const ALSO_DESTRUCTIVE = new Set([
      'remove_exercise_from_plan',
      'leave_group',
      'forget_memory',
      'revoke_data_sharing',
      'set_group_sharing',
      'block_user',
      // Revisão do #582: substitui a lista de categorias, e `[]` revoga (`revokeLiveGrant`).
      'grant_data_sharing',
    ]);

    const wrong: string[] = [];

    for (const { tool } of tools) {
      const a = tool.annotations ?? {};

      // Os dois hints têm de estar PRESENTES em toda tool: o validador do
      // portal exige `readOnlyHint` inclusive nas de escrita, onde é `false`.
      if (typeof a.readOnlyHint !== 'boolean' || typeof a.destructiveHint !== 'boolean') {
        wrong.push(`${tool.name}: readOnlyHint e destructiveHint precisam ser declarados`);
        continue;
      }

      if (READ.test(tool.name)) {
        if (a.readOnlyHint !== true) wrong.push(`${tool.name}: esperado readOnlyHint`);
        continue;
      }

      if (a.readOnlyHint === true) {
        wrong.push(`${tool.name}: marcada readOnlyHint mas o nome indica escrita`);
        continue;
      }

      const shouldBeDestructive = DESTRUCTIVE.test(tool.name) || ALSO_DESTRUCTIVE.has(tool.name);

      // `destructiveHint` tem default TRUE na spec quando readOnlyHint é falso.
      // Escrita comum precisa declarar `false` explicitamente, senão o Claude
      // pede confirmação a cada refeição registrada — e o silêncio aqui é
      // indistinguível de esquecimento.
      if (a.destructiveHint !== shouldBeDestructive) {
        wrong.push(`${tool.name}: esperado destructiveHint=${shouldBeDestructive}`);
      }
    }

    expect(wrong.sort()).toEqual([]);
  });

  /**
   * O recorte de três camadas do chat hospedado (ADR 022).
   *
   * O agente Python **deriva** deste campo o que oferece ao modelo, e é por isso
   * que a guarda mora aqui e não lá: `apps/agent/src/fatia_agent/chat/tool_policy.py`
   * herda esta checagem em vez de duplicá-la, e uma tool nova que nasça sem a
   * anotação perderia a capacidade em silêncio — ninguém liga "o chat não
   * registra mais peso" a um campo esquecido num decorator.
   */
  it('classifica toda tool quanto a confirmação no chat', () => {
    const restritas = new Set(Object.values(NUNCA_PELA_IA).flat());
    const wrong: string[] = [];

    for (const { file, tool } of tools) {
      const a = tool.annotations ?? {};

      if (typeof a.confirmableHint !== 'boolean') {
        wrong.push(`${tool.name}: confirmableHint precisa ser declarado`);
        continue;
      }

      // Ler não precisa de confirmação, e marcá-la faria a tool entrar duas vezes
      // no catálogo do prompt — uma por camada. Ver `todas_permitidas`.
      if (a.readOnlyHint === true && a.confirmableHint !== false) {
        wrong.push(`${tool.name}: readOnlyHint com confirmableHint — ler não confirma`);
        continue;
      }

      // Apagar entra no chat com o cartão (#481), mas só o registro de nutrição, treino e
      // progresso: o cartão nomeia o que vai sumir (`PreviaDaAcaoService`), e é isso que a
      // pessoa confirma. Uma destrutiva de outro domínio confirmável é decisão que não foi
      // tomada — cai aqui em vez de entrar no chat por um campo trocado.
      if (
        a.destructiveHint === true &&
        a.confirmableHint === true &&
        !APAGA_COM_CARTAO.test(file)
      ) {
        wrong.push(`${tool.name}: apagar com cartão só em nutrição, treino, progresso e memórias`);
        continue;
      }

      if (a.readOnlyHint === false) {
        const esperado = !restritas.has(tool.name);
        if (a.confirmableHint !== esperado) {
          wrong.push(`${tool.name}: esperado confirmableHint=${esperado}`);
        }
      }
    }

    expect(wrong.sort()).toEqual([]);
  });

  // --- Inferência hospedada (issue #165) ---
  //
  // Quem chama o `/mcp` é o modelo do usuário: a inferência é dele, e não passa
  // pelo nosso gateway. Custo de IA para a Fatia numa chamada MCP é zero **por
  // construção** — e é uma propriedade que se perde em silêncio. Basta uma tool
  // que internamente chame IA hospedada (reconhecer foto de refeição é o
  // exemplo óbvio) para o usuário pedir pelo Claude dele e a conta cair aqui.
  //
  // Não há sintoma: a tool funciona, o teste passa, o log não muda. O primeiro
  // sinal é a fatura. Por isso a classificação é campo obrigatório e a exceção
  // é uma lista explícita — a decisão tem de ser tomada de propósito, do jeito
  // que a ADR 018 define, e não descoberta depois.

  /**
   * Tools autorizadas a valer `hostedInference: true`.
   *
   * **Vazia hoje, e é assim que tem de ser.** As 88 tools de hoje só leem e
   * gravam dado — verificado: não há nenhuma integração com provedor de IA no
   * repositório (ADR 015). O guarda nasce verde de propósito; o que ele protege
   * é o dia em que alguém expuser a primeira capacidade de IA via MCP.
   *
   * Acrescentar um nome aqui **não** é formalidade: é declarar que a Fatia
   * aceita pagar a inferência daquela chamada, com o caso registrado na ADR 018
   * (cujo default é o oposto — capacidade que custa inferência não se expõe
   * pelo MCP; o cliente traz o resultado pronto, como `log_meal` já faz).
   */
  const HOSTED_INFERENCE_TOOLS = new Set<string>();

  it('classifica toda tool quanto a inferência hospedada', () => {
    // Campo ausente é o modo de falha que interessa: tool nova entra sem
    // ninguém pensar no assunto, e `undefined` não é `true` — passaria batido
    // no caso seguinte. Aqui ele é erro, não omissão tolerada.
    const missing = tools
      .filter(({ tool }) => typeof tool.hostedInference !== 'boolean')
      .map(({ tool }) => tool.name)
      .sort();

    expect(missing).toEqual([]);
  });

  it('não deixa tool disparar inferência paga pela Fatia sem decisão explícita', () => {
    const undeclared = tools
      .filter(({ tool }) => tool.hostedInference === true)
      .map(({ tool }) => tool.name)
      .filter((name) => !HOSTED_INFERENCE_TOOLS.has(name))
      .sort();

    expect(undeclared).toEqual([]);

    // A exceção não pode sobreviver ao motivo dela. Nome que saiu do catálogo —
    // ou tool que voltou a ser `false` — deixaria uma permissão pendurada,
    // pronta para cobrir a próxima tool que se chamasse assim.
    const stale = [...HOSTED_INFERENCE_TOOLS]
      .filter((name) => !tools.some(({ tool }) => tool.name === name && tool.hostedInference))
      .sort();

    expect(stale).toEqual([]);
  });

  it('não serve a classificação de custo no fio, junto das anotações da spec', () => {
    // `mcp-tool.registry.ts` faz `annotations: { title, ...tool.annotations }`:
    // tudo que estiver em `annotations` vai para o cliente em TODA sessão que
    // lista as tools. `hostedInference` é política interna de custo, não
    // anotação da spec — mover o campo para lá o publicaria sem que nada mais
    // no repositório reclamasse. Este caso é o que reclama.
    const SPEC_KEYS = new Set([
      'title',
      'readOnlyHint',
      'destructiveHint',
      'idempotentHint',
      'openWorldHint',
      // Fora da spec e **no fio de propósito**, ao contrário de `hostedInference`:
      // quem lê é um cliente, o agente da Fatia, que deriva dele o recorte de três
      // camadas do chat (ADR 022). É justamente o argumento do `tool_policy.py` —
      // um campo que o servidor já serve em toda sessão, em vez de uma lista de
      // nomes mantida à mão do outro lado. Cliente MCP externo ignora chave que
      // não conhece, e o custo é uma linha por tool no payload.
      'confirmableHint',
    ]);

    const leaked: string[] = [];

    for (const { tool } of tools) {
      for (const key of Object.keys(tool.annotations ?? {})) {
        if (!SPEC_KEYS.has(key)) leaked.push(`${tool.name}.annotations.${key}`);
      }
    }

    expect(leaked.sort()).toEqual([]);
  });

  // --- Exemplos de invocação (issue #111) ---
  //
  // Toda tool de escrita termina a description com uma chamada concreta. O que
  // dá valor ao exemplo não é ele existir, é continuar verdadeiro: exemplo que
  // não passaria na validação induz o modelo ao erro, e nesse caso é PIOR que
  // exemplo nenhum. Por isso o guarda faz o parse de verdade contra o schema,
  // em vez de um `description.includes('Exemplo')`.

  const writeTools = tools.filter(({ tool }) => tool.annotations?.readOnlyHint === false);

  /**
   * Isenções declaradas: `delete_my_account` e, abaixo, `export_my_data`.
   *
   * O input é um literal único, já soletrado duas vezes na própria description.
   * Um exemplo ali não acrescentaria informação — acrescentaria uma chamada
   * completa e disparável, sem ID para buscar antes, fechando a description num
   * template pronto para colar logo depois da frase que manda nunca chamar por
   * iniciativa própria. Todas as outras 13 tools destrutivas pedem um ID que o
   * modelo não tem, e essa fricção é justamente o que se quer preservar aqui.
   */
  //
  // `export_my_data` deixou de ser leitura na #481 (o link abre sem login) e entrou aqui por
  // outro motivo: o input é vazio, e `Exemplo: {}` não ensina nada a ninguém.
  const EXAMPLE_EXEMPT = new Set(['delete_my_account', 'export_my_data']);

  it('tem exemplo de invocação em toda tool de escrita', () => {
    const missing = writeTools
      .filter(({ tool }) => !EXAMPLE_EXEMPT.has(tool.name))
      .filter(({ tool }) => extractExamples(tool.description).length === 0)
      .map(({ tool }) => tool.name)
      .sort();

    expect(missing).toEqual([]);

    // A isenção não pode sobreviver à tool: nome que saiu do catálogo vira
    // permissão silenciosa para a próxima tool que se chamar assim.
    const stale = [...EXAMPLE_EXEMPT]
      .filter((name) => !writeTools.some(({ tool }) => tool.name === name))
      .sort();

    expect(stale).toEqual([]);
  });

  it('tem exemplo em JSON válido e de uma linha', () => {
    // Separado do caso acima de propósito: "não tem exemplo" e "tem exemplo
    // quebrado" são erros diferentes, e a mensagem tem de dizer qual é.
    //
    // A checagem de linha única é à parte porque `JSON.parse` aceita `\n` sem
    // reclamar — a regra não é sobre parse, é sobre o que vai no fio: template
    // literal multilinha embute a indentação do source dentro da description
    // servida ao cliente, gastando token à toa e deixando o exemplo à mercê de
    // quem reflui ou trunca o texto do catálogo.
    const broken: string[] = [];

    for (const { tool } of tools) {
      for (const example of extractExamples(tool.description)) {
        if (/[\n\r]/.test(example)) {
          broken.push(
            `${tool.name}: exemplo quebrado em mais de uma linha — use concatenação de strings, não template literal`,
          );
          continue;
        }
        try {
          JSON.parse(example);
        } catch (err) {
          broken.push(`${tool.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    expect(broken.sort()).toEqual([]);
  });

  it('tem exemplo que valida contra o inputSchema da própria tool', () => {
    const invalid: string[] = [];

    for (const { tool } of tools) {
      const examples = extractExamples(tool.description);
      if (examples.length === 0) continue;

      // Cast localizado: `z.object` sobre o shape genérico estoura a
      // instanciação de tipos (TS2589), mesmo motivo do cast do caso de `$ref`.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const object = z.object(tool.inputSchema as any) as any;
      const contract = object.strict() as ZodTypeAny;

      let keysOnly: ZodTypeAny;
      try {
        keysOnly = deepStrict(object as ZodTypeAny, '');
      } catch (err) {
        // Reportado junto com o resto em vez de derrubar o loop: o teste falha
        // do mesmo jeito, e sem esconder o que as outras tools têm a dizer.
        invalid.push(
          `${tool.name} (deepStrict): ${err instanceof Error ? err.message : String(err)}`,
        );
        continue;
      }

      for (const raw of examples) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          continue; // já reportado pelo caso do JSON válido
        }

        // Duas passadas: o schema original valida tipo, enum, obrigatório e
        // min/max; a cópia estrita pega chave que não existe mais, em qualquer
        // nível. Renomear um campo e esquecer o exemplo cai na segunda.
        for (const [rule, schema] of [
          ['contrato', contract],
          ['chave desconhecida', keysOnly],
        ] as const) {
          const result = schema.safeParse(parsed);
          if (result.success) continue;
          const issue = result.error.issues[0];
          invalid.push(
            `${tool.name} (${rule}): ${issue.path.join('.') || '(raiz)'} — ${issue.message}`,
          );
        }
      }
    }

    expect(invalid.sort()).toEqual([]);
  });

  it('não exige exemplo em tool somente-leitura', () => {
    // Guarda do guarda. Generalizar a exigência para as 87 tools custa token em
    // toda sessão sem ganho equivalente: input de tool de leitura é curto e
    // raramente ambíguo. Se um dia toda tool de leitura ganhar exemplo, este
    // caso cai — e a decisão volta à mesa em vez de acontecer por inércia.
    const readOnlyWithoutExample = tools.filter(
      ({ tool }) =>
        tool.annotations?.readOnlyHint === true && extractExamples(tool.description).length === 0,
    );

    expect(readOnlyWithoutExample.length).toBeGreaterThan(0);
  });
});

describe('o que a IA do chat nunca faz (#481)', () => {
  /**
   * O que a IA do chat nunca faz, nem com cartão (#481). A lista é **travada**: a restrita que
   * vira confirmável e a confirmável que vira restrita reprovam aqui, e a decisão volta à mesa
   * em vez de acontecer por uma anotação trocada.
   */
  it('restringe exatamente o que causa dano à pessoa, e nada além', () => {
    const restritas = todas
      .filter(
        ({ tool }) =>
          tool.annotations.readOnlyHint !== true && tool.annotations.confirmableHint !== true,
      )
      .map(({ tool }) => tool.name)
      .sort();
    expect(restritas).toEqual(Object.values(NUNCA_PELA_IA).flat().sort());
  });

  it('toda escrita de nutrição, treino, água, peso e passos é confirmável e tem categoria', () => {
    const errados = todas
      .filter(({ file }) => DOMINIOS_QUE_A_IA_APAGA.test(file))
      .filter(({ tool }) => tool.annotations.readOnlyHint === false)
      .filter(({ tool }) => !SEM_CATEGORIA_DE_PROPOSITO.has(tool.name))
      .filter(({ tool }) => tool.annotations.confirmableHint !== true || !tool.aiCategory)
      .map(({ tool }) => tool.name)
      .sort();
    expect(errados).toEqual([]);
  });
});

/**
 * O contrato do cartão no chat hospedado (#384, prancha IA-Ferramentas): toda tool diz como
 * aparece na conversa. Leitura → um formato de cartão; escrita confirmável → o cartão de
 * confirmação (nada a declarar); o resto, que a IA nunca faz → a tela do app que faz.
 */
describe('cartão de cada tool no chat (#384)', () => {
  const navigation = readFileSync(
    resolve(REPO_ROOT, 'packages/api-client/src/navigation.ts'),
    'utf8',
  );
  const rotas = [...navigation.matchAll(/pattern: '([^']+)'/g)].map((m) => m[1].split('/'));
  const casaComRota = (path: string) => {
    const seg = path.split('/');
    return rotas.some(
      (r) =>
        r.length === seg.length &&
        r.every(
          (p, i) =>
            p.startsWith(':') === seg[i].startsWith(':') && (p.startsWith(':') || p === seg[i]),
        ),
    );
  };

  // Decisão do dono (#384): toda tool tem formato explícito — não existe Tabela "padrão" para
  // quem esqueceu de declarar. Leitura escolhe um formato de consulta; confirmável usa o cartão
  // de confirmação (ou o formato da prancha, como "Desbloquear conquistas" → Selos); restrita
  // leva à tela do app. Tool nova sem nada disso reprova aqui.
  const CONFIRMAVEIS_COM_OUTRO_CARTAO: Record<string, string> = { refresh_achievements: 'badges' };

  it('toda tool do chat declara o cartão, ou a tela do app, de forma explícita', () => {
    const errados: string[] = [];
    for (const { tool } of tools.filter(
      ({ tool }) => (tool.surface ?? 'entidade') === 'entidade',
    )) {
      const a = tool.annotations;
      const restrita = a.readOnlyHint !== true && a.confirmableHint !== true;
      const conhecido = !!tool.card && (CHAT_CARD_FORMATS as readonly string[]).includes(tool.card);
      if (restrita) {
        if (!tool.appOnly) errados.push(`${tool.name}: restrita sem appOnly`);
        if (tool.card) errados.push(`${tool.name}: restrita com card`);
        continue;
      }
      if (tool.appOnly) errados.push(`${tool.name}: appOnly sem ser restrita`);
      if (!conhecido) {
        errados.push(`${tool.name}: sem card conhecido (${String(tool.card)})`);
        continue;
      }
      if (a.readOnlyHint === true && tool.card === 'confirm') {
        errados.push(`${tool.name}: leitura com cartão de confirmação`);
      }
      if (a.readOnlyHint !== true) {
        const esperado = CONFIRMAVEIS_COM_OUTRO_CARTAO[tool.name] ?? 'confirm';
        if (tool.card !== esperado)
          errados.push(`${tool.name}: ${tool.card} (esperado ${esperado})`);
      }
    }
    expect(errados.sort()).toEqual([]);
  });

  it('a tela de cada restrita é uma rota que existe no PWA e no app', () => {
    const errados = tools
      .filter(({ tool }) => tool.appOnly)
      .filter(({ tool }) => !tool.appOnly!.screen.trim() || !casaComRota(tool.appOnly!.path))
      .map(({ tool }) => `${tool.name}: ${tool.appOnly!.path}`);
    expect(errados.sort()).toEqual([]);
  });

  it('o `:campo` do caminho é um argumento da tool', () => {
    const errados: string[] = [];
    for (const { tool } of tools.filter(({ tool }) => tool.appOnly)) {
      for (const [, campo] of tool.appOnly!.path.matchAll(/:(\w+)/g)) {
        if (!(campo in tool.inputSchema)) errados.push(`${tool.name}: :${campo}`);
      }
    }
    expect(errados).toEqual([]);
  });
});

describe('modo da IA por categoria (ADR 039, #385)', () => {
  const entidade = tools.filter(({ tool }) => (tool.surface ?? 'entidade') === 'entidade');
  // O que "nunca é automático" pela prancha Al-M24: apagar, cobrança e assinatura,
  // compartilhar com a equipe e publicar no mural. Nenhuma dessas pode ter categoria de
  // Automático — sem categoria, a escrita sempre pede o OK.
  const NUNCA_AUTOMATICO =
    /^(delete|forget_all|share|stop_sharing|revoke|set_group_sharing|create_group_post|comment_on|accept_group_invite|join_group|adopt_group|accept_plan_offer|decline_plan_offer|.*subscription|.*billing|.*checkout)/;

  it('só confirmável tem categoria, e nenhuma do que nunca é automático', () => {
    // Apagar ganhou categoria na #481 — "Desligado" tira a exclusão do catálogo junto com o
    // registro —, mas segue fora do automático: sem inversa e nunca elegível.
    const errados = entidade
      .filter(({ tool }) => tool.aiCategory)
      .filter(
        ({ tool }) =>
          tool.annotations.confirmableHint !== true ||
          (NUNCA_AUTOMATICO.test(tool.name) && !/^delete_/.test(tool.name)),
      )
      .map(({ tool }) => tool.name);
    expect(errados).toEqual([]);
  });

  it('apagar nunca é automático, nem com categoria (#481)', () => {
    const apagam = entidade.filter(
      ({ tool }) => tool.annotations.destructiveHint === true || /^delete_/.test(tool.name),
    );
    expect(apagam.length).toBeGreaterThan(0);
    const errados = apagam
      .filter(
        ({ tool }) =>
          autoEligible(tool) || Object.prototype.hasOwnProperty.call(AUTO_UNDO, tool.name),
      )
      .map(({ tool }) => tool.name);
    expect(errados).toEqual([]);
  });

  it('as do compartilhamento e do mural continuam confirmáveis sem categoria', () => {
    const errados = entidade
      .filter(({ file }) => /[\\/]sharing[\\/]/.test(file))
      .filter(({ tool }) => tool.aiCategory)
      .map(({ tool }) => tool.name);
    expect(errados).toEqual([]);
  });

  it('toda operação inversa é de uma tool que existe, com categoria, confirmável e que não apaga', () => {
    const porNome = new Map(entidade.map(({ tool }) => [tool.name, tool]));
    const errados = Object.keys(AUTO_UNDO).filter((nome) => {
      const tool = porNome.get(nome);
      return !tool || !autoEligible(tool) || tool.annotations.destructiveHint === true;
    });
    expect(errados).toEqual([]);
  });

  it('nenhuma tool lê ou muda o modo por categoria (ADR 039, item 8)', () => {
    const errados = entidade
      .filter(({ tool }) =>
        /(ai_mode|write_mode|ai_settings|auto_write|category_mode)/.test(tool.name),
      )
      .map(({ tool }) => tool.name);
    expect(errados).toEqual([]);
  });

  it('"Apagar todas" as memórias é só no app: não existe forget_all_memories', () => {
    expect(entidade.map(({ tool }) => tool.name)).not.toContain('forget_all_memories');
  });
});

/**
 * As três anotações que o diretório de plugins do ChatGPT exige em **toda** tool, com boolean
 * explícito (#568): sem uma delas o envio para com `annotations_required`. Conferidas no
 * `tools/list` servido de verdade, e não na classe: o que o portal lê é o fio.
 */
describe('anotações exigidas pelo diretório do ChatGPT (#568)', () => {
  const servidas: Partial<Record<(typeof SUPERFICIES)[number], ToolServida[]>> = {};

  beforeAll(async () => {
    for (const superficie of SUPERFICIES) servidas[superficie] = await catalogoServido(superficie);
  });

  it.each(SUPERFICIES)(
    'serve readOnlyHint, destructiveHint e openWorldHint em toda tool (%s)',
    (s) => {
      const sem = servidas[s]!.flatMap((tool) =>
        (['readOnlyHint', 'destructiveHint', 'openWorldHint'] as const)
          .filter((hint) => typeof tool.annotations?.[hint] !== 'boolean')
          .map((hint) => `${tool.name}.${hint}`),
      );
      expect(servidas[s]!.length).toBeGreaterThan(0);
      expect(sem.sort()).toEqual([]);
    },
  );

  /**
   * `openWorldHint: true` é o que leva o dado ou o conteúdo do usuário a outras pessoas:
   * publica no mural, envia a quem pediu, inscreve num ranking, abre o dado para a equipe ou
   * cria um link que abre sem login. O resto fica na conta da pessoa (e nas comunidades
   * fechadas de que ela faz parte, só lendo), que é o "bounded private account or workspace"
   * da OpenAI. Nenhuma tool MCP alcança a internet pública: o Open Food Facts é só do REST.
   *
   * A lista é **travada**: tool que passa a publicar, ou que deixa de publicar, reprova aqui.
   */
  it('marca openWorldHint exatamente no que publica, envia ou expõe dado a outras pessoas', () => {
    const openWorldNames = (s: (typeof SUPERFICIES)[number]) =>
      servidas[s]!.filter((t) => t.annotations.openWorldHint === true)
        .map((t) => t.name)
        .sort();
    expect(openWorldNames('entidade')).toEqual([
      'accept_group_invite',
      'accept_plan_offer',
      'answer_questionnaire',
      'comment_on_group_post',
      'create_group_post',
      'decline_plan_offer',
      'export_my_data',
      'grant_data_sharing',
      'join_group',
      'join_group_challenge',
      'set_agenda_interest',
      'set_group_sharing',
      'submit_assessment_request',
      'unblock_user',
      'vote_group_poll',
    ]);
    expect(openWorldNames('intencao')).toEqual([
      'export_my_data',
      'grant_data_sharing',
      'set_group_sharing',
    ]);
  });

  it('decide de propósito o openWorldHint de toda escrita de comunidade, avaliação e conta', () => {
    // É onde a fronteira passa perto: uma escrita nova desses domínios não herda `false` por
    // esquecimento. Ou ela publica (`OPEN_WORLD_TOOLS`), ou diz por que não (`CLOSED_WORLD_…`).
    const PERTO_DA_FRONTEIRA = /[\\/](sharing|assessments|users)[\\/]/;
    const semDecisao = todas
      .filter(({ file, tool }) => PERTO_DA_FRONTEIRA.test(file) && !tool.annotations.readOnlyHint)
      .map(({ tool }) => tool.name)
      .filter((nome) => !(nome in OPEN_WORLD_TOOLS) && !(nome in CLOSED_WORLD_SOCIAL_WRITES))
      .sort();
    expect(semDecisao).toEqual([]);

    // A decisão não sobrevive à tool: nome que saiu do catálogo deixaria uma permissão pendurada.
    const nomes = new Set(todas.map(({ tool }) => tool.name));
    const orfas = [...Object.keys(OPEN_WORLD_TOOLS), ...Object.keys(CLOSED_WORLD_SOCIAL_WRITES)]
      .filter((nome) => !nomes.has(nome))
      .sort();
    expect(orfas).toEqual([]);
    expect(Object.keys(OPEN_WORLD_TOOLS).filter((n) => n in CLOSED_WORLD_SOCIAL_WRITES)).toEqual(
      [],
    );
  });

  /**
   * A régua da OpenAI (§6.3): `destructiveHint: false` "only for additive writes", e
   * "overwriting" e "cancellation" são `true`, mesmo com desfazer. O que só acrescenta está
   * nesta lista **travada**: escrita nova que não entrar aqui precisa ir como destrutiva no fio.
   */
  const ADDITIVE_WRITES = [
    'accept_group_invite',
    'add_exercise_to_plan',
    'add_meal_item',
    'clone_exercise',
    'comment_on_group_post',
    'copy_day',
    'copy_meal',
    'create_custom_exercise',
    'create_custom_food',
    'create_food_portion',
    'create_goal',
    'create_group_post',
    'create_habit',
    'create_reminder',
    'create_training_block',
    'create_workout_plan',
    'export_my_data',
    'join_group',
    'log_assessment',
    'log_circuit_result',
    'log_meal',
    'log_meal_template',
    'log_plan_meal',
    'log_set',
    'log_steps',
    'log_water',
    'log_weight',
    'mark_inbox_read',
    'refresh_achievements',
    'register_agenda_session',
    'save_meal_template',
    'save_memory',
    'save_session_as_plan',
    'set_agenda_interest',
    'start_workout_session',
  ];

  it('serve destructiveHint: false só na leitura e na escrita que apenas acrescenta', () => {
    const additive = servidas
      .entidade!.filter((t) => !t.annotations.readOnlyHint && !t.annotations.destructiveHint)
      .map((t) => t.name)
      .sort();
    expect(additive).toEqual(ADDITIVE_WRITES);
  });

  it('sobrescrever não vira apagar no chat: só o fio muda, e o agente sabe distinguir', () => {
    const served = new Map(servidas.entidade!.map((t) => [t.name, t.annotations]));
    // O chat desenha "Excluir" e tira da gravação automática pela anotação da classe.
    const classOf = new Map(tools.map(({ tool }) => [tool.name, tool.annotations]));
    for (const name of ['update_meal', 'set_nutrition_goals', 'log_habit']) {
      expect(classOf.get(name)!.destructiveHint).toBe(false);
      expect(served.get(name)).toMatchObject({ destructiveHint: true, overwriteHint: true });
    }
    // O que apaga não leva `overwriteHint`: é por ele que o agente libera a automática.
    const wrong = tools
      .filter(({ tool }) => tool.annotations.destructiveHint)
      .filter(({ tool }) => 'overwriteHint' in served.get(tool.name)!)
      .map(({ tool }) => tool.name);
    expect(wrong).toEqual([]);
  });

  it('toda tool que sobrescreve existe e tem o motivo escrito', () => {
    const names = new Set(todas.map(({ tool }) => tool.name));
    expect(Object.keys(OVERWRITING_TOOLS).filter((n) => !names.has(n))).toEqual([]);
    expect(Object.values(OVERWRITING_TOOLS).filter((reason) => reason.length < 20)).toEqual([]);
  });

  /**
   * A justificativa de cada hint, em inglês, para o formulário da OpenAI (`justification_required`
   * na lista de erros de envio, embora as diretrizes digam que não é mais exigida). Gerada do
   * código, para nunca justificar um valor que o fio não serve. `GRAVAR_HINTS=1` regrava.
   */
  it('mantém docs/CHATGPT_TOOL_HINTS.md igual às anotações servidas', () => {
    const arquivo = resolve(REPO_ROOT, 'docs/CHATGPT_TOOL_HINTS.md');
    const atual = renderHintsDocument(tools.map(({ tool }) => tool));
    if (process.env.GRAVAR_HINTS === '1') writeFileSync(arquivo, atual);
    expect(readFileSync(arquivo, 'utf8')).toBe(atual);
  });
});

/** O `docs/CHATGPT_TOOL_HINTS.md`: as três anotações de cada tool de entidade e o porquê. */
function renderHintsDocument(catalogo: McpToolDef[]): string {
  const ordenado = [...catalogo].sort((a, b) => a.name.localeCompare(b.name));
  const withHint = (hint: 'readOnlyHint' | 'destructiveHint' | 'openWorldHint') =>
    ordenado
      .filter((tool) => wireAnnotations(tool)[hint] === true)
      .map((tool) => `\`${tool.name}\``);
  const linhas = [
    '# Anotações das tools para o diretório do ChatGPT',
    '',
    '> **Gerado** por `apps/api/src/mcp/__tests__/tool-catalog.spec.ts` (#568). Não edite à mão:',
    '> mude a tool ou `apps/api/src/mcp/tool-hints.ts` e rode o spec com `GRAVAR_HINTS=1`.',
    '',
    `As ${ordenado.length} tools que o \`tools/list\` serve, com os três hints que a OpenAI exige e a`,
    'justificativa de cada valor, em inglês, para o formulário de envio. O critério está em',
    '`tool-hints.ts` e no [checklist do ChatGPT](./CHATGPT_SUBMISSION_CHECKLIST.md).',
    '',
    `- \`readOnlyHint: true\` (${withHint('readOnlyHint').length}): as de leitura.`,
    `- \`destructiveHint: true\` (${withHint('destructiveHint').length}): ${withHint('destructiveHint').join(', ')}.`,
    `- \`openWorldHint: true\` (${withHint('openWorldHint').length}): ${withHint('openWorldHint').join(', ')}.`,
    '',
  ];
  for (const tool of ordenado) {
    const a = wireAnnotations(tool);
    const j = hintJustifications(tool);
    linhas.push(
      `## \`${tool.name}\``,
      '',
      `- \`readOnlyHint: ${a.readOnlyHint}\`: ${j.readOnlyHint}`,
      `- \`destructiveHint: ${a.destructiveHint}\`: ${j.destructiveHint}`,
      `- \`openWorldHint: ${a.openWorldHint}\`: ${j.openWorldHint}`,
      '',
    );
  }
  return linhas.join('\n');
}
