import 'reflect-metadata';
import type { AiWriteCategory } from '@prisma/client';
import type { ZodRawShape, z } from 'zod';

/**
 * A gravação automática que o agente pede (ADR 039, #385): a conversa, a volta do agente e a
 * chamada. Vem do header `x-fatia-auto-write` e só é aceita depois de a API conferir que a
 * conversa é de quem chama e que a categoria da tool está em Automático.
 */
export interface McpAutoWriteRequest {
  conversationId: string;
  runId: string;
  toolCallId: string;
  /** Só consulta o que esta chamada gravou; nunca executa (timeout do agente, #385). */
  lookup?: true;
}

export interface McpToolContext {
  userId: string;
  timezone: string;
  autoWrite?: McpAutoWriteRequest;
  /**
   * Quem chama precisa do id da própria conta (o `id` do `get_me`): só o agente hospedado, que
   * o usa como dono da conversa. Para qualquer outro cliente ele não sai (#572).
   */
  revealOwnerId?: boolean;
}

/**
 * Anotações da spec MCP. O diretório de conectores da Anthropic exige que toda
 * tool declare `title` e o hint aplicável — é o requisito 2 da submissão, e o
 * passo "Tools" do portal recusa quem não tem.
 *
 * Os dois campos são **obrigatórios**, não opcionais. Dois motivos:
 *
 * 1. `destructiveHint` tem default **true** na spec quando `readOnlyHint` é
 *    falso. Omitir numa escrita comum faria o Claude pedir confirmação a cada
 *    refeição registrada.
 * 2. O validador do portal de submissão exige `readOnlyHint` presente em toda
 *    tool, inclusive nas de escrita, onde o valor é `false`. Deixar implícito
 *    é indistinguível de esquecimento — para o portal e para quem lê o código.
 */
export interface McpToolAnnotations {
  /** Só lê; nunca altera estado. Dispensa confirmação por chamada. */
  readOnlyHint: boolean;
  /**
   * Apaga ou torna irrecuperável. O Claude sempre confirma antes. O que só sobrescreve fica
   * `false` aqui e vai `true` no fio: ver `OVERWRITING_TOOLS` em `mcp/tool-hints.ts`.
   */
  destructiveHint: boolean;
  /**
   * Escreve — o chat hospedado pode propô-la, e só executa depois de a pessoa aprovar na
   * tela (ADR 022).
   *
   * **Não é anotação da spec MCP**, e sim política nossa servida no mesmo
   * objeto: o cliente MCP externo ignora um campo que não conhece, e o agente
   * da Fatia deriva dela o recorte de três camadas em `chat/tool_policy.py` —
   * `readOnlyHint` executa direto, `confirmableHint` passa pelo modal, o resto
   * nunca é oferecido ao modelo.
   *
   * **Obrigatório, não opcional com default `false`**, pelo mesmo motivo dos
   * dois acima: um default classificaria toda tool nova como não-confirmável,
   * ou seja fora do chat, e a capacidade sumiria sem ninguém ligar o sintoma à
   * anotação esquecida. Quem esquece, esquece na direção que dá para notar.
   *
   * Junto de `destructiveHint: true` só nas exclusões de nutrição, treino e progresso
   * (ADR 051): o cartão nomeia o registro que some, e apagar nunca é automático. O que causa
   * dano à pessoa — excluir a conta, compartilhar, consentir, exportar, bloquear — fica `false`,
   * numa lista travada no `tool-catalog.spec.ts`.
   */
  confirmableHint: boolean;
}

/**
 * Qual recorte do catálogo uma tool integra (eval da fronteira de tools,
 * `docs/eval-fronteira-de-tools.md`). `entidade` é o catálogo de sempre, uma tool por
 * entidade; `intencao` é o braço B, uma tool por intenção, servido só com o header
 * `x-fatia-superficie: intencao` e a flag `MCP_SUPERFICIE_INTENCAO`.
 */
export type McpSurface = 'entidade' | 'intencao';

/**
 * O formato do cartão de uma consulta no chat hospedado (prancha IA-Cartoes, #384). É o `kind`
 * do artefato que a tela desenha; `report` é a Tabela, o padrão de quem não tem outro.
 */
export const CHAT_CARD_FORMATS = [
  'metric',
  'bars',
  'timeline',
  'list',
  'report',
  'range',
  'progress',
  'comparison',
  'scoreboard',
  'badges',
  'instructions',
  'file',
  // O cartão de confirmação das escritas (Gravar / Ajustar). Não é consulta: é o formato de
  // toda confirmável, e o resultado depois do sim pode vir num dos formatos acima.
  'confirm',
] as const;
export type ChatCardFormat = (typeof CHAT_CARD_FORMATS)[number];

/**
 * A tela do app que faz o que o chat não faz (as ações sem volta, prancha IA-Ferramentas).
 * `path` é a rota comum ao PWA e ao app (`navigation.ts`); um `:campo` é trocado pelo argumento
 * de mesmo nome que a IA mandou, e sem ele a tela abre na rota de cima.
 */
export interface ChatAppOnly {
  screen: string;
  path: string;
}

export interface McpToolDef<S extends ZodRawShape = ZodRawShape> {
  name: string;
  /** Nome de exibição, legível por humano. Exigido pelo diretório. */
  title: string;
  description: string;
  annotations: McpToolAnnotations;
  /**
   * A execução desta tool dispara inferência **paga pela Fatia** (visão, LLM,
   * embedding) — issue #165.
   *
   * Serve para uma armadilha de custo que não tem sintoma até a fatura: quem
   * chama o `/mcp` é o modelo do usuário, e chamada de cliente MCP externo não
   * passa pelo nosso gateway de IA. Logo, hoje ela custa **zero** de inferência
   * para a Fatia. Expor uma tool que internamente chama IA hospedada inverte
   * isso em silêncio: o usuário pede pelo Claude dele e a conta cai aqui, sem
   * nada no caminho para acusar. O de melhor margem vira o de pior.
   *
   * **Obrigatório, não opcional com default `false`** — pelo mesmo motivo já
   * escrito acima para `destructiveHint`: um default faria justamente a tool
   * cara nascer classificada como grátis, que é o caso que este campo existe
   * para impedir. Quem esquece, esquece na direção errada.
   *
   * **Fora de `annotations` de propósito.** O registry serve `annotations`
   * no fio (`mcp-tool.registry.ts`), em toda sessão que lista as tools: isto é
   * política interna de custo, não anotação da spec MCP, e não tem por que ser
   * lido pelo cliente nem gastar contexto dele.
   *
   * A política de quando `true` é aceitável está na ADR 018. O guarda em
   * `tool-catalog.spec.ts` reprova qualquer tool que declare `true` sem estar
   * na lista de exceções de lá — a decisão tem de ser de propósito.
   */
  hostedInference: boolean;
  inputSchema: S;
  execute(input: z.infer<z.ZodObject<S>>, ctx: McpToolContext): Promise<unknown>;
  /**
   * A carga tipada que uma tela desenha a partir do resultado (`structuredContent`).
   *
   * Opcional, e só para leitura que vira cartão no chat hospedado: a métrica do dia,
   * a série de peso, a tabela de refeições. O agente repassa isto à tela como
   * artefato **sem** pôr no contexto do modelo — é o que faz o número chegar inteiro
   * à tela sem passar pelos olhos de quem poderia transcrevê-lo errado. O formato é
   * o de `apps/agent/.../chat/artefatos.py`; o que não se encaixa é descartado lá.
   */
  artifact?(result: unknown, input: z.infer<z.ZodObject<S>>): Record<string, unknown> | null;
  /**
   * O formato do cartão desta tool no chat (#384). **Toda** tool que o chat alcança declara —
   * leitura, um formato de consulta; confirmável, `confirm` — e a restrita declara `appOnly`.
   * Não há formato padrão: o `tool-catalog.spec.ts` reprova quem não declara. Não vai no fio do
   * MCP: é contrato da tela do chat, servido em `GET /chat/tool-catalog`.
   */
  card?: ChatCardFormat;
  /** Só nas restritas (nunca feitas pela IA): a tela que a pessoa abre para fazer. */
  appOnly?: ChatAppOnly;
  /**
   * A categoria do modo da IA (ADR 039, tela Configurações da IA, #385): Registros do dia,
   * Treino, Metas ou Memórias. Só nas confirmáveis. "Desligado" tira a tool do catálogo do
   * modelo; "Automático" a executa sem pausa **se** ela tiver operação inversa
   * (`chat/auto-write/undo-specs.ts`). Sem categoria, a escrita sempre pede o OK — é o caso de
   * compartilhar, publicar no mural e o resto do que "nunca é automático". Não vai no fio do
   * MCP: o conector usa a confirmação do cliente (ADR 039, item 8).
   */
  aiCategory?: AiWriteCategory;
  /**
   * Ausente é `entidade`: as 100 e tantas tools do catálogo não declaram nada, e o
   * recorte de sempre continua sendo o default. Só as tools de intenção declaram.
   */
  surface?: McpSurface;
  /** Tool de intenção: as tools de entidade cujas pernas o `execute` percorre. */
  compoe?: readonly string[];
}

export const MCP_TOOL_METADATA = 'mcp:tool';

export const McpTool = (): ClassDecorator => (target) => {
  Reflect.defineMetadata(MCP_TOOL_METADATA, true, target);
};
