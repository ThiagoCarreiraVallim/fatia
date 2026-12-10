import { GatewayTimeoutException, Injectable, Logger } from '@nestjs/common';
import { AiPaidBy } from '@prisma/client';
import { AiAccessService, type Pagador } from './ai-access.service';
import { AiUsageService } from './ai-usage.service';
import { AiConsentService } from '../chat/consent/ai-consent.service';
import type { AiCallUnits } from './ai-pricing';
import {
  AgentAdapter,
  type AgentCapabilities,
  type AgentLabel,
  type AgentLabelReading,
  type AgentMealRecognition,
  type AgentStream,
  type AgentTranscription,
  type AgentUsage,
  type StaffTurnInput,
  type StaffTurnReply,
  type TurnInput,
  spentUsage,
} from './agent.adapter';

/** O que vai em `AiUsage.feature`. */
type AiFeature =
  | 'chat'
  | 'chat_title'
  | 'transcription'
  | 'meal_photo'
  | 'label_photo'
  | 'web_search'
  | 'staff_assistant';

/** O nome do lançamento do assistente da equipe no `AiUsage` (#411). */
export const STAFF_ASSISTANT_FEATURE = 'staff_assistant' satisfies AiFeature;

/**
 * O nome da busca na web do chat no `AI_PRICE_TABLE`: o preço de **uma** busca vai
 * em `in`, na escala da tabela (micro-dólares por milhão de unidades). A busca é a
 * ferramenta `web_search` do agente (#384), que chama o plugin `web` do OpenRouter
 * numa chamada à parte, só com a pergunta; cada chamada é uma busca.
 */
export const WEB_SEARCH_MODEL = 'openrouter-web-search';

/**
 * A IA hospedada, num lugar só: **portão de plano e cota → quem paga → agente →
 * uso gravado**, nesta ordem, em todo método que gasta inferência.
 *
 * Antes cada ponto de uso (turno, ditado e título no `ChatService`, foto no
 * `MealRecognitionService`) repetia a sequência à mão, e um teste por regex era
 * o que lembrava a próxima rota de passar pelo portão. Agora o `AgentAdapter` só
 * é injetável aqui dentro (o `AiModule` não o exporta): quem quer IA pede a este
 * serviço, e o portão e o livro-caixa vêm junto.
 *
 * **Gravar o uso nunca lança.** A resposta já foi paga quando a gravação
 * acontece; derrubar a resposta por causa do livro-caixa seria cobrar sem
 * entregar. A falha fica no log, sem conteúdo.
 */
@Injectable()
export class HostedAiService {
  private readonly logger = new Logger(HostedAiService.name);

  constructor(
    private readonly access: AiAccessService,
    private readonly usage: AiUsageService,
    private readonly agent: AgentAdapter,
    private readonly consent: AiConsentService,
  ) {}

  /** `true` quando esta instância tem agente configurado. */
  configured(): boolean {
    return this.agent.configured();
  }

  /** Foto e ditado disponíveis nesta instância. Nunca lança. */
  capabilities(): Promise<AgentCapabilities> {
    return this.agent.capabilities();
  }

  /** O voto vai ao trace do turno. Não é inferência: sem portão e sem custo. */
  sendFeedback(runId: string, review: 'like' | 'dislike' | null, reasons: string[]) {
    return this.agent.sendFeedback(runId, review, reasons);
  }

  /**
   * Abre um turno de chat. O portão roda antes de `buildInput`, que recebe a
   * comunidade do assento (o agente padrão da conversa, Fase 7c).
   *
   * O uso do turno só é conhecido no fim do stream: quem abriu chama
   * `HostedTurn.finish` com o que leu, inclusive quando o stream quebrou.
   */
  async openTurn(
    userId: string,
    buildInput: (seatGroupId: string | null) => Promise<TurnInput>,
  ): Promise<HostedTurn> {
    const payer = await this.gate(userId);
    const stream = await this.agent.openTurn(await buildInput(payer.groupId));
    return new HostedTurn(
      stream,
      (feature, model, units) => this.record(userId, payer, feature, model, units),
      (text) => this.titleFor(userId, payer, text),
    );
  }

  /**
   * Um turno do assistente da equipe (#411). Quem paga é a comunidade
   * (`paidBy=GROUP`), e não o plano de quem pergunta: o aceite e a cota do mês
   * da equipe são conferidos antes, pelo `StaffAssistantService`. Aqui vale a
   * cota do dia de sempre (pessoa e instância), e o custo vai ao livro-caixa
   * mesmo quando o turno falha depois de chegar ao provedor.
   */
  async staffTurn(userId: string, groupId: string, input: StaffTurnInput): Promise<StaffTurnReply> {
    await this.usage.assertDentroDaCota(userId);
    const payer: Pagador = { paidBy: AiPaidBy.GROUP, groupId };
    let reply: StaffTurnReply;
    try {
      reply = await this.agent.staffTurn({ ...input, traceUser: userId });
    } catch (error) {
      // O turno pode ter chegado ao provedor antes de cair (revisão do #513): o
      // que o agente reportou entra; sem relato, um lançamento não medido.
      await this.record(
        userId,
        payer,
        STAFF_ASSISTANT_FEATURE,
        ...modelAndUnits(spentUsage(error)),
      );
      throw error;
    }
    if (reply.usage.length === 0) {
      await this.record(userId, payer, STAFF_ASSISTANT_FEATURE, null, {});
    }
    for (const u of reply.usage) {
      await this.record(userId, payer, STAFF_ASSISTANT_FEATURE, ...modelAndUnits(u));
    }
    return reply;
  }

  /**
   * O ditado do composer (#141). O texto volta para o campo de mensagem e não
   * vira turno: quem decide mandar é a pessoa, depois de ler.
   */
  async transcribe(userId: string, audio: Buffer, contentType: string): Promise<{ text: string }> {
    const payer = await this.gate(userId);
    let transcription: AgentTranscription;
    try {
      transcription = await this.agent.transcribe(audio, contentType, userId);
    } catch (error) {
      // Truncada ou fora de forma: o agente devolveu o consumo junto do erro. Estourou o tempo
      // (no agente ou aqui): o provedor pode ter cobrado sem dizer quanto, e a chamada entra como
      // não medida, como o turno quebrado — sumir dela é que não pode. As outras recusas (formato,
      // duração, agente fora do ar, provedor recusou) não chegam a gastar.
      const spent = spentUsage(error);
      if (spent) {
        await this.record(userId, payer, 'transcription', ...modelAndUnits(spent));
      } else if (error instanceof GatewayTimeoutException) {
        await this.record(userId, payer, 'transcription', null, {});
      }
      throw error;
    }
    // A transcrição é uma chamada de chat com o áudio (#488): tokens de entrada e de saída.
    await this.record(userId, payer, 'transcription', ...modelAndUnits(transcription.usage));
    return { text: transcription.text };
  }

  /** Foto JPEG já sem metadados → alimentos candidatos. Não grava refeição. */
  async recognizeMeal(userId: string, jpeg: Buffer): Promise<Omit<AgentMealRecognition, 'usage'>> {
    const payer = await this.gate(userId);
    const { items, note, usage } = await this.agent.recognizeMeal(jpeg, userId);
    await this.record(userId, payer, 'meal_photo', ...modelAndUnits(usage));
    return { items, note };
  }

  /**
   * Foto JPEG já sem metadados da tabela nutricional → valores lidos (#375).
   * Não grava nada: a pessoa confere e salva pelo caminho do alimento próprio.
   */
  async readLabel(userId: string, jpeg: Buffer): Promise<AgentLabel> {
    const payer = await this.gate(userId);
    let reading: AgentLabelReading;
    try {
      reading = await this.agent.readLabel(jpeg, userId);
    } catch (error) {
      // O provedor respondeu fora de forma e cobrou: sem isto, foto ilegível
      // repetida seria inferência de graça, fora da cota.
      const spent = spentUsage(error);
      if (spent) await this.record(userId, payer, 'label_photo', ...modelAndUnits(spent));
      throw error;
    }
    await this.record(userId, payer, 'label_photo', ...modelAndUnits(reading.usage));
    return reading.label;
  }

  /**
   * O nome da conversa. **Herda o direito do turno que a abriu**, em vez de passar
   * pelo portão de novo: só existe pela `HostedTurn`, que só existe depois do
   * portão. Conferir a cota outra vez trocaria três consultas por um título que,
   * barrado, deixaria a conversa com o recorte da primeira mensagem — e o custo é
   * gravado do mesmo jeito, com o mesmo pagador do turno.
   */
  private async titleFor(userId: string, payer: Pagador, text: string): Promise<string | null> {
    const generated = await this.agent.title(text, userId);
    if (!generated) return null;
    await this.record(userId, payer, 'chat_title', ...modelAndUnits(generated.usage));
    return generated.title;
  }

  /**
   * Aceite, plano e cota (ADR 024), e quem paga (ADR 025). O aceite vem primeiro e mora aqui,
   * na fronteira, e não em cada rota (#384): turno, ditado, foto do prato e rótulo passam todos
   * por este portão, e nada sai para o provedor sem o "Concordo" da pessoa.
   */
  private async gate(userId: string): Promise<Pagador> {
    await this.consent.assertChatConsent(userId);
    return AiAccessService.pagoPor(await this.access.assertPodeUsar(userId));
  }

  private async record(
    userId: string,
    payer: Pagador,
    feature: AiFeature,
    model: string | null,
    units: AiCallUnits,
  ): Promise<void> {
    try {
      await this.usage.record(userId, { feature, ...payer, model, units });
    } catch (error) {
      this.logger.error(`Uso de IA não gravado (${feature}): ${(error as Error).name}`);
    }
  }
}

/** Um turno aberto: o stream do agente e o que só ele pode fazer depois do portão. */
export class HostedTurn {
  constructor(
    readonly stream: AgentStream,
    private readonly recordUsage: (
      feature: AiFeature,
      model: string | null,
      units: AiCallUnits,
    ) => Promise<void>,
    private readonly generateTitle: (text: string) => Promise<string | null>,
  ) {}

  /**
   * Grava o consumo do turno, um lançamento por modelo. Nunca lança.
   *
   * Turno sem nenhum `usage` vira um lançamento **não medido**, e não nenhum:
   * um turno caro não pode entrar como grátis.
   */
  async finish(usageByModel: ReadonlyMap<string, AiCallUnits>, webSearches = 0): Promise<void> {
    // A busca é cobrada da pessoa pela mesma cota do turno (decisão de 2026-11-05),
    // num lançamento próprio: a margem por recurso separa conversa de busca.
    if (webSearches > 0) {
      await this.recordUsage('web_search', WEB_SEARCH_MODEL, {
        inputUnits: webSearches,
        outputUnits: 0,
      });
    }
    if (usageByModel.size === 0) {
      await this.recordUsage('chat', null, {});
      return;
    }
    for (const [model, units] of usageByModel) await this.recordUsage('chat', model, units);
  }

  /** O nome da conversa nova, com o custo no livro-caixa. `null` em qualquer falha. */
  title(text: string): Promise<string | null> {
    return this.generateTitle(text);
  }
}

/** `usage` das rotas auxiliares → o que `AiUsageService.record` espera. */
function modelAndUnits(usage: AgentUsage | null): [string | null, AiCallUnits] {
  if (!usage) return [null, {}];
  return [usage.model, { inputUnits: usage.inputUnits, outputUnits: usage.outputUnits }];
}
