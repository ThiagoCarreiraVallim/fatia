import { requestTitle } from '../../assessments/assessment-notices';
import { BadRequestException, Injectable } from '@nestjs/common';
import { z, type ZodError } from 'zod';
import { PrismaService } from '../../common/prisma.service';
import { McpToolRegistry } from '../../mcp/mcp-tool.registry';
import { TIPO_DA_REFEICAO } from '../../nutrition/mcp/list-meals.tool';
import { gramsFromPortion, visiblePortions } from '../../nutrition/helpers/portion';
import { blockedUserIds } from '../../sharing/block.service';
import { reminderTitle } from '../../notifications/reminders/reminder-rules';
import {
  CAMPOS,
  COMPOSTOS,
  FOCO_DO_BLOCO,
  OCULTOS,
  ROTULO_DO_REGISTRO,
  dataEHora,
  dia,
  tipoDoCampo,
  type ContextoDoFormato,
  type TipoDeRegistro,
} from './rotulos';
import { readableExercises } from '../../workout/helpers/exercise-access';
import { nutrientKeySlug } from '../../nutrition/nutrient-target.service';
import { snapshotGoalRanges } from '../../sharing/nutrition-document';

export interface LinhaDaPrevia {
  rotulo: string;
  valor: string;
}

export type PreviaDaAcao =
  | { valida: true; linhas: LinhaDaPrevia[] }
  | { valida: false; linhas: LinhaDaPrevia[]; problema: string };

const numero = (valor: number, casas = 1) =>
  valor.toLocaleString('pt-BR', { maximumFractionDigits: casas });

interface AdocaoArgs {
  groupId: string;
  templateId: string;
  applyGoals?: boolean;
}

type CampoDaMeta =
  | 'kcalMin'
  | 'kcalMax'
  | 'proteinMinG'
  | 'proteinMaxG'
  | 'carbsMinG'
  | 'carbsMaxG'
  | 'fatMinG'
  | 'fatMaxG';

const FAIXAS_DAS_METAS: ReadonlyArray<[string, CampoDaMeta, CampoDaMeta, string]> = [
  ['Calorias', 'kcalMin', 'kcalMax', 'kcal'],
  ['Proteína', 'proteinMinG', 'proteinMaxG', 'g'],
  ['Carboidrato', 'carbsMinG', 'carbsMaxG', 'g'],
  ['Gordura', 'fatMinG', 'fatMaxG', 'g'],
];

const faixa = (min: number, max: number) =>
  min === max ? numero(min, 0) : `${numero(min, 0)}–${numero(max, 0)}`;

/**
 * As metas do retrato de nutrição (v1 em faixas ou v2 do editor, #407), ou
 * `null` se ele não traz. As mesmas faixas que o adotar aplica.
 */
function snapshotGoals(snapshot: unknown): Record<CampoDaMeta, number> | null {
  return snapshotGoalRanges(snapshot);
}

/** Cartão é para ler de relance: depois disso, "e mais N". */
const MAX_ITENS_DO_MODELO = 5;

/** "2 × colher de sopa (50 g) de Arroz" ou "120 g de Arroz", como foi registrado. */
function descricaoDoItem(item: {
  foodName: string;
  grams: number;
  portionLabel: string | null;
  portionQuantity: number | null;
}): string {
  return item.portionLabel && item.portionQuantity
    ? `${numero(item.portionQuantity, 2)} × ${item.portionLabel} (${numero(item.grams)} g) de ${item.foodName}`
    : `${numero(item.grams)} g de ${item.foodName}`;
}

/**
 * O que uma escrita pausada vai fazer, em português de gente (ADR 022).
 *
 * O cartão de confirmação mostrava os argumentos crus — `mealType: LUNCH`,
 * `[{"foodId":163,"grams":150}]` —, e quem confirma é quem menos sabe ler isso.
 * Aqui os argumentos passam pelo **mesmo** `inputSchema` que o `/mcp` aplica na
 * execução, os campos viram rótulos (`rotulos.ts`) e cada id vira o nome do que
 * ele aponta, lido só dentro da conta de quem pergunta.
 *
 * O resumo **descreve** a chamada; não a altera. O que executa continua sendo o
 * `tool_call` guardado no checkpoint do agente (ADR 023).
 *
 * Argumento que o `/mcp` recusaria volta como `valida: false`: sem isto a pessoa
 * confirmava uma escrita que falharia de qualquer jeito, e só descobria depois.
 */
@Injectable()
export class PreviaDaAcaoService {
  constructor(
    private readonly registry: McpToolRegistry,
    private readonly prisma: PrismaService,
  ) {}

  async previa(
    usuario: { id: string; timezone: string },
    nome: string,
    argumentos: unknown,
    agora: Date = new Date(),
  ): Promise<PreviaDaAcao> {
    const tool = this.registry.buscar(nome);
    if (!tool || tool.annotations?.confirmableHint !== true) {
      throw new BadRequestException('Esta ação não pede confirmação.');
    }
    const lido = z.object(tool.inputSchema).safeParse(argumentos ?? {});
    if (!lido.success) {
      return { valida: false, linhas: [], problema: problemaDe(lido.error) };
    }

    const ctx: ContextoDoFormato = { timezone: usuario.timezone || 'UTC', agora };
    const linhas: LinhaDaPrevia[] = [];
    for (const [campo, valor] of Object.entries(lido.data as Record<string, unknown>)) {
      if (valor === undefined || valor === null) continue;
      // O id da tool vence o oculto: `nutrientKey` não diz nada ao lado do rótulo, mas é o
      // próprio registro quando a tool o apaga (#481).
      const tipo = tipoDoCampo(nome, campo);
      if (!tipo && OCULTOS.has(campo)) continue;

      if (campo === 'items' && Array.isArray(valor)) {
        for (const item of valor) {
          const descricao = await this.itemDeRefeicao(usuario.id, item as Record<string, unknown>);
          if (descricao === null) return naoEncontrado(linhas);
          linhas.push({ rotulo: 'Item', valor: descricao });
        }
        continue;
      }
      if (campo === 'exercises' && Array.isArray(valor)) {
        const ordem = await this.novaOrdem(usuario.id, valor as { id: string; order: number }[]);
        if (ordem === null) return naoEncontrado(linhas);
        linhas.push({ rotulo: 'Nova ordem', valor: ordem });
        continue;
      }

      if (tipo) {
        const descricao = await this.resolver(tipo, valor, usuario.id, ctx);
        if (descricao === null) return naoEncontrado(linhas);
        linhas.push({ rotulo: ROTULO_DO_REGISTRO[tipo], valor: descricao });
        continue;
      }

      const definicao = CAMPOS[campo];
      if (!definicao || COMPOSTOS.has(campo)) continue;
      const formatado = definicao.formato ? definicao.formato(valor, ctx) : String(valor);
      if (formatado) linhas.push({ rotulo: definicao.rotulo, valor: formatado });
    }
    if (nome === 'adopt_group_plan') {
      linhas.push(...(await this.goalsBeforeAndAfter(usuario.id, lido.data as AdocaoArgs)));
    }
    return { valida: true, linhas };
  }

  /**
   * Trocar as metas pelas de um plano da comunidade sobrescreve as pessoais
   * (#396): o cartão mostra cada faixa como está e como fica. O modelo é lido
   * com a mesma restrição do título (publicado, comunidade da URL, membro ativo).
   */
  private async goalsBeforeAndAfter(userId: string, args: AdocaoArgs): Promise<LinhaDaPrevia[]> {
    if (args.applyGoals !== true) return [];
    const modelo = await this.prisma.groupPlanTemplate.findFirst({
      where: {
        id: args.templateId,
        groupId: args.groupId,
        kind: 'NUTRITION',
        publishedAt: { not: null },
        group: { memberships: { some: { userId, status: 'ACTIVE' } } },
      },
      select: { snapshot: true },
    });
    const plano = snapshotGoals(modelo?.snapshot);
    if (!plano) return [];
    const agora = await this.prisma.userGoals.findUnique({ where: { userId } });
    return FAIXAS_DAS_METAS.map(([rotulo, min, max, unidade]) => {
      const depois = `${faixa(plano[min], plano[max])} ${unidade}`;
      if (!agora) return { rotulo, valor: `sem meta → ${depois}` };
      const antes = `${faixa(agora[min], agora[max])} ${unidade}`;
      return { rotulo, valor: antes === depois ? `${antes} (igual)` : `${antes} → ${depois}` };
    });
  }

  private async itemDeRefeicao(userId: string, item: Record<string, unknown>) {
    const gramas = typeof item.grams === 'number' ? `${numero(item.grams)} g de ` : '';
    if (typeof item.foodId === 'number' && typeof item.portionId === 'string') {
      // "2 × colher de sopa (50 g)": como a pessoa disse, e o peso que vai ser gravado.
      const [nome, medida] = await Promise.all([
        this.resolver('alimento', item.foodId, userId),
        this.prisma.foodPortion.findFirst({
          where: { id: item.portionId, foodId: item.foodId, ...visiblePortions(userId) },
          select: { label: true, grams: true },
        }),
      ]);
      if (nome === null || !medida) return null;
      const vezes = typeof item.quantity === 'number' ? item.quantity : 1;
      const total = numero(gramsFromPortion(medida.grams, vezes));
      return `${numero(vezes, 2)} × ${medida.label} (${total} g) de ${nome}`;
    }
    if (typeof item.foodId === 'number') {
      const nome = await this.resolver('alimento', item.foodId, userId);
      return nome === null ? null : `${gramas}${nome}`;
    }
    const nome =
      typeof item.foodName === 'string' && item.foodName.trim() ? item.foodName.trim() : null;
    if (!nome) return null;
    // Fora do catálogo, as calorias são as que o assistente estimou: é o número
    // que vai ser gravado, e quem confirma precisa vê-lo.
    const kcal = typeof item.kcal === 'number' ? ` (${Math.round(item.kcal)} kcal)` : '';
    return `${gramas}${nome}${kcal}`;
  }

  private async novaOrdem(userId: string, exercicios: { id: string; order: number }[]) {
    const nomes: string[] = [];
    for (const exercicio of [...exercicios].sort((a, b) => a.order - b.order)) {
      const nome = await this.resolver('exercicioDoPlano', exercicio.id, userId);
      if (nome === null) return null;
      nomes.push(nome);
    }
    return nomes.map((nome, i) => `${i + 1}. ${nome}`).join(' · ');
  }

  /** O nome do registro, ou `null` se ele não existe **para esta pessoa**. */
  private async resolver(
    tipo: TipoDeRegistro,
    valor: unknown,
    userId: string,
    ctx: ContextoDoFormato = { timezone: 'UTC', agora: new Date() },
  ): Promise<string | null> {
    const id = valor as never;
    switch (tipo) {
      case 'alimento': {
        const food = await this.prisma.food.findFirst({
          where: { id, OR: [{ createdByUserId: null }, { createdByUserId: userId }] },
          select: { name: true },
        });
        return food?.name ?? null;
      }
      case 'grupo': {
        const grupo = await this.prisma.foodGroup.findUnique({
          where: { id },
          select: { name: true },
        });
        return grupo?.name ?? null;
      }
      case 'exercicio': {
        const exercicio = await this.prisma.exercise.findFirst({
          where: { id, ...readableExercises(userId) },
          select: { name: true },
        });
        return exercicio?.name ?? null;
      }
      case 'plano': {
        const plano = await this.prisma.workoutPlan.findFirst({
          where: { id, userId },
          select: { name: true },
        });
        return plano?.name ?? null;
      }
      case 'treino': {
        const sessao = await this.prisma.workoutSession.findFirst({
          where: { id, userId },
          select: { startedAt: true, plan: { select: { name: true } } },
        });
        if (!sessao) return null;
        const quando = dataEHora(sessao.startedAt.toISOString(), ctx);
        return sessao.plan ? `${sessao.plan.name} (${quando})` : `Treino de ${quando}`;
      }
      case 'refeicao': {
        const refeicao = await this.prisma.meal.findFirst({
          where: { id, userId },
          select: { mealType: true, eatenAt: true },
        });
        if (!refeicao) return null;
        return `${TIPO_DA_REFEICAO[refeicao.mealType] ?? 'Refeição'} de ${dataEHora(refeicao.eatenAt.toISOString(), ctx)}`;
      }
      case 'itemDaRefeicao': {
        const item = await this.prisma.mealItem.findFirst({
          where: { id, meal: { userId } },
          select: { foodName: true, grams: true, portionLabel: true, portionQuantity: true },
        });
        return item ? descricaoDoItem(item) : null;
      }
      case 'meta': {
        const meta = await this.prisma.goal.findFirst({
          where: { id, userId },
          select: { title: true },
        });
        return meta?.title ?? null;
      }
      case 'memoria': {
        const memoria = await this.prisma.userMemory.findFirst({
          where: { id, userId },
          select: { content: true },
        });
        return memoria?.content ?? null;
      }
      case 'comunidade': {
        // Só a comunidade de que a pessoa é membro ativo: o nome de outra não vaza.
        const membro = await this.prisma.groupMembership.findFirst({
          where: { groupId: id, userId, status: 'ACTIVE' },
          select: { group: { select: { name: true } } },
        });
        return membro?.group.name ?? null;
      }
      case 'planoDaComunidade': {
        // Só plano publicado de comunidade de que a pessoa é membro ativo.
        const modelo = await this.prisma.groupPlanTemplate.findFirst({
          where: {
            id,
            publishedAt: { not: null },
            group: { memberships: { some: { userId, status: 'ACTIVE' } } },
          },
          select: { title: true },
        });
        return modelo?.title ?? null;
      }
      case 'desafioDaComunidade': {
        // Só desafio de comunidade de que a pessoa é membro ativo.
        const desafio = await this.prisma.groupChallenge.findFirst({
          where: { id, group: { memberships: { some: { userId, status: 'ACTIVE' } } } },
          select: { title: true },
        });
        return desafio?.title ?? null;
      }
      case 'postDaComunidade': {
        // Só post no ar de comunidade de que a pessoa é membro ativo, e nunca
        // de quem tem bloqueio com ela (#394): o cartão não mostra o que o
        // mural esconde.
        const escondidos = await blockedUserIds(this.prisma, userId);
        const post = await this.prisma.groupPost.findFirst({
          where: {
            id,
            removedAt: null,
            group: { memberships: { some: { userId, status: 'ACTIVE' } } },
            ...(escondidos.length > 0
              ? { OR: [{ publishedAs: 'GROUP' }, { author: { userId: { notIn: escondidos } } }] }
              : {}),
          },
          select: { body: true, poll: { select: { question: true } } },
        });
        if (!post) return null;
        const linha = (post.poll?.question ?? post.body).replace(/\s+/g, ' ').trim();
        return linha.length > 60 ? `${linha.slice(0, 59)}…` : linha || 'Post com imagem';
      }
      case 'opcaoDaEnquete': {
        // Mesmo filtro do `postDaComunidade`: a opção da enquete de quem tem
        // bloqueio com a pessoa não ganha rótulo no cartão.
        const escondidos = await blockedUserIds(this.prisma, userId);
        const opcao = await this.prisma.groupPollOption.findFirst({
          where: {
            id,
            poll: {
              post: {
                removedAt: null,
                group: { memberships: { some: { userId, status: 'ACTIVE' } } },
                ...(escondidos.length > 0
                  ? {
                      OR: [{ publishedAs: 'GROUP' }, { author: { userId: { notIn: escondidos } } }],
                    }
                  : {}),
              },
            },
          },
          select: { label: true },
        });
        return opcao?.label ?? null;
      }
      case 'peso': {
        const registro = await this.prisma.weightLog.findFirst({
          where: { id, userId },
          select: { weightKg: true, loggedAt: true },
        });
        return registro
          ? `${numero(registro.weightKg)} kg, ${dataEHora(registro.loggedAt.toISOString(), ctx)}`
          : null;
      }
      case 'passos': {
        const registro = await this.prisma.stepLog.findFirst({
          where: { id, userId },
          select: { steps: true, date: true },
        });
        return registro
          ? `${registro.steps.toLocaleString('pt-BR')} passos, ${dia(registro.date, ctx)}`
          : null;
      }
      case 'habito': {
        const habito = await this.prisma.habit.findFirst({
          where: { id, userId },
          select: { name: true },
        });
        return habito?.name ?? null;
      }
      case 'lembrete': {
        const lembrete = await this.prisma.reminder.findFirst({ where: { id, userId } });
        return lembrete ? reminderTitle(lembrete) : null;
      }
      case 'agua': {
        const registro = await this.prisma.waterLog.findFirst({
          where: { id, userId },
          select: { ml: true, date: true },
        });
        return registro
          ? `${registro.ml.toLocaleString('pt-BR')} ml, ${dia(registro.date, ctx)}`
          : null;
      }
      case 'serie': {
        const serie = await this.prisma.sessionSet.findFirst({
          where: { id, session: { userId } },
          select: { setNumber: true, exercise: { select: { name: true } } },
        });
        return serie ? `${serie.exercise.name}, série ${serie.setNumber}` : null;
      }
      case 'medida': {
        const medida = await this.prisma.foodPortion.findFirst({
          where: { id, ...visiblePortions(userId) },
          select: { label: true, grams: true, food: { select: { name: true } } },
        });
        return medida ? `${medida.label} (${numero(medida.grams)} g) de ${medida.food.name}` : null;
      }
      case 'modelo': {
        const modelo = await this.prisma.mealTemplate.findFirst({
          where: { id, userId },
          select: {
            name: true,
            items: {
              orderBy: { position: 'asc' },
              select: { foodName: true, grams: true, portionLabel: true, portionQuantity: true },
            },
          },
        });
        if (!modelo) return null;
        const itens = modelo.items.slice(0, MAX_ITENS_DO_MODELO).map(descricaoDoItem);
        const resto = modelo.items.length - itens.length;
        return `${modelo.name}: ${itens.join(', ')}${resto > 0 ? ` e mais ${resto}` : ''}`;
      }
      // Plano alimentar (#376): tudo pelo dono do plano, nunca pelo id solto.
      case 'planoAlimentar': {
        const plano = await this.prisma.nutritionPlan.findFirst({
          where: { id, userId },
          select: { version: true },
        });
        return plano ? `Plano alimentar v${plano.version}` : null;
      }
      case 'refeicaoDoPlano': {
        const refeicao = await this.prisma.nutritionPlanMeal.findFirst({
          where: { id, plan: { userId } },
          select: { name: true },
        });
        return refeicao?.name ?? null;
      }
      case 'opcaoDoPlano': {
        const opcao = await this.prisma.nutritionPlanOption.findFirst({
          where: { id, meal: { plan: { userId } } },
          select: {
            position: true,
            items: { orderBy: { position: 'asc' }, select: { foodName: true } },
          },
        });
        return opcao
          ? `Opção ${opcao.position + 1}: ${opcao.items.map((i) => i.foodName).join(', ')}`
          : null;
      }
      case 'itemDoPlano': {
        const item = await this.prisma.nutritionPlanItem.findFirst({
          where: { id, option: { meal: { plan: { userId } } } },
          select: {
            foodName: true,
            grams: true,
            option: { select: { meal: { select: { name: true } } } },
          },
        });
        return item
          ? `${numero(item.grams)} g de ${item.foodName} (${item.option.meal.name})`
          : null;
      }
      case 'equivalenteDoPlano': {
        const equivalente = await this.prisma.nutritionPlanEquivalent.findFirst({
          where: { id, item: { option: { meal: { plan: { userId } } } } },
          select: { foodName: true, grams: true },
        });
        return equivalente ? `${numero(equivalente.grams)} g de ${equivalente.foodName}` : null;
      }
      case 'trocaDoPlano': {
        const troca = await this.prisma.nutritionSwap.findFirst({
          where: { id, plan: { userId } },
          select: { foodName: true, item: { select: { foodName: true } } },
        });
        return troca ? `${troca.foodName} no lugar de ${troca.item.foodName}` : null;
      }
      // Plano de treino recebido e agenda (#379): sempre pela pessoa que recebeu.
      case 'planoRecebido': {
        const oferta = await this.prisma.planOffer.findFirst({
          where: { id, userId },
          select: {
            author: { select: { name: true } },
            versions: { orderBy: { version: 'desc' }, take: 1, select: { title: true } },
          },
        });
        const titulo = oferta?.versions[0]?.title;
        if (!titulo) return null;
        return oferta.author?.name ? `${titulo}, de ${oferta.author.name}` : titulo;
      }
      case 'versaoDoPlanoRecebido': {
        const versao = await this.prisma.planOfferVersion.findFirst({
          where: { id, offer: { userId } },
          select: { title: true, version: true },
        });
        if (!versao) return null;
        return versao.version > 1 ? `${versao.title} v${versao.version}` : versao.title;
      }
      // Questionário da equipe (#391): sempre pela pessoa que responde.
      case 'questionarioPedido': {
        const resposta = await this.prisma.questionnaireResponse.findFirst({
          where: { id, userId },
          select: { dispatch: { select: { title: true, author: { select: { name: true } } } } },
        });
        if (!resposta) return null;
        const { title, author } = resposta.dispatch;
        return author?.name ? `${title}, de ${author.name}` : title;
      }
      // Avaliação pedida pela equipe (#383): só o pedido da própria pessoa.
      case 'avaliacaoPedida': {
        const pedido = await this.prisma.assessmentRequest.findFirst({
          where: { id, userId },
          select: { dueOn: true, requestedBy: { select: { name: true } } },
        });
        if (!pedido) return null;
        const titulo = requestTitle(pedido.dueOn);
        return pedido.requestedBy?.name ? `${titulo}, de ${pedido.requestedBy.name}` : titulo;
      }
      case 'sessaoDaAgenda': {
        const sessao = await this.prisma.plannedSession.findFirst({
          where: { id, userId },
          select: { date: true, order: true, plan: { select: { name: true } } },
        });
        return sessao
          ? `${sessao.plan.name}, sessão ${sessao.order}, ${dia(sessao.date, ctx)}`
          : null;
      }
      // Apagar com cartão (#481): o registro que some, e só se for da própria pessoa.
      case 'fotoDaRefeicao': {
        const refeicao = await this.prisma.meal.findFirst({
          where: { id, userId, photoFileId: { not: null } },
          select: { mealType: true, eatenAt: true },
        });
        if (!refeicao) return null;
        return `${TIPO_DA_REFEICAO[refeicao.mealType] ?? 'Refeição'} de ${dataEHora(refeicao.eatenAt.toISOString(), ctx)}`;
      }
      case 'alimentoProprio': {
        const food = await this.prisma.food.findFirst({
          where: { id, createdByUserId: userId },
          select: { name: true },
        });
        return food?.name ?? null;
      }
      case 'medidaPropria': {
        const medida = await this.prisma.foodPortion.findFirst({
          where: { id, createdByUserId: userId },
          select: { label: true, grams: true, food: { select: { name: true } } },
        });
        return medida ? `${medida.label} (${numero(medida.grams)} g) de ${medida.food.name}` : null;
      }
      case 'exercicioProprio': {
        const exercicio = await this.prisma.exercise.findFirst({
          where: { id, createdByUserId: userId },
          select: { name: true },
        });
        return exercicio?.name ?? null;
      }
      case 'metaDeNutriente': {
        // As mesmas chaves que `NutrientTargetService.delete` tenta: a crua e a normalizada.
        const cru = String(valor);
        const metas = await this.prisma.nutrientTarget.findMany({
          where: { userId, nutrientKey: { in: [cru, nutrientKeySlug(cru)] } },
          select: { label: true, unit: true, min: true, max: true, nutrientKey: true },
        });
        const meta = metas.find((m) => m.nutrientKey === cru) ?? metas[0];
        if (!meta) return null;
        const limite = (v: number) => `${numero(v, 0)} ${meta.unit}`;
        const faixaDaMeta =
          meta.min !== null && meta.max !== null
            ? `${numero(meta.min, 0)}–${limite(meta.max)}`
            : meta.max !== null
              ? `até ${limite(meta.max)}`
              : meta.min !== null
                ? `pelo menos ${limite(meta.min)}`
                : null;
        return faixaDaMeta ? `${meta.label} (${faixaDaMeta})` : meta.label;
      }
      case 'bloco': {
        const bloco = await this.prisma.trainingBlock.findFirst({
          where: { id, userId },
          select: { kind: true, weeksTotal: true, startDate: true },
        });
        if (!bloco) return null;
        const foco = FOCO_DO_BLOCO[bloco.kind] ?? 'Bloco';
        return `${foco}, ${bloco.weeksTotal} semanas, desde ${dia(bloco.startDate, ctx)}`;
      }
      case 'exercicioDoPlano': {
        const doPlano = await this.prisma.workoutPlanExercise.findFirst({
          where: { id, plan: { userId } },
          select: { exercise: { select: { name: true } } },
        });
        return doPlano?.exercise.name ?? null;
      }
    }
  }
}

function naoEncontrado(linhas: LinhaDaPrevia[]): PreviaDaAcao {
  return {
    valida: false,
    linhas,
    problema: 'Não encontrei o registro que esta ação altera. Peça de novo ao assistente.',
  };
}

/** "Faltou informar: quando" — com o nome do campo em português, nunca o da tool. */
function problemaDe(erro: ZodError): string {
  const faltando = new Set<string>();
  const errados = new Set<string>();
  for (const issue of erro.issues) {
    const campo = String(issue.path.find((parte) => typeof parte === 'string') ?? '');
    const rotulo = (
      CAMPOS[campo]?.rotulo ?? (campo === 'items' ? 'itens' : 'um dado')
    ).toLowerCase();
    const ausente = issue.code === 'invalid_type' && issue.received === 'undefined';
    (ausente ? faltando : errados).add(rotulo);
  }
  const partes: string[] = [];
  if (faltando.size) partes.push(`Faltou informar: ${[...faltando].join(', ')}.`);
  if (errados.size) partes.push(`Não está certo: ${[...errados].join(', ')}.`);
  return `${partes.join(' ')} Peça de novo ao assistente.`;
}
