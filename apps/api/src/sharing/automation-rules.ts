import { BadRequestException } from '@nestjs/common';
import { AutomationAction, AutomationTrigger } from '@fatia/db';

/**
 * Regras puras das automações (#409, Pn-31). Sem Prisma, sem Nest além da
 * exceção: o que cada gatilho lê, o que cada ação aceita e a regra de saúde.
 *
 * **Nenhum gatilho usa dado de saúde.** Cada gatilho declara as tabelas de
 * onde o evento sai (`TRIGGER_SOURCES`), e nenhuma delas pode estar em
 * `HEALTH_DATA_MODELS`: resposta de questionário, peso, dor, refeição,
 * água, passos, treino, meta ou consentimento por categoria (a avaliação
 * física, #383, entra na lista quando ganhar tabela). O teste
 * (`automation-rules.spec.ts`) confronta as duas listas; um gatilho novo que
 * leia uma dessas tabelas quebra o teste antes de entrar. Os parâmetros também
 * são fechados: só as chaves de `TRIGGER_PARAM_KEYS`, ids de convite, programa
 * ou oferta. Não há como escrever "peso acima de X" numa regra.
 */

/** Tabelas com dado de saúde, ou o consentimento que libera dado de saúde. */
export const HEALTH_DATA_MODELS = [
  'QuestionnaireResponse',
  'QuestionnaireDispatch',
  'WeightLog',
  'Meal',
  'MealItem',
  'WaterLog',
  'StepLog',
  'WorkoutSession',
  'SessionSet',
  'WorkoutCheckin',
  // A dor e o esforço do pós-treino.
  'SessionFeedback',
  'NutritionPlanLog',
  'Goal',
  // O consentimento por categoria e a trilha de leitura.
  'ProfessionalLink',
  'ProfessionalAccessLog',
] as const;

/** De onde cada gatilho tira o evento. Só administração da comunidade. */
export const TRIGGER_SOURCES: Record<AutomationTrigger, readonly string[]> = {
  MEMBER_JOINED: ['GroupMembership'],
  JOINED_VIA_INVITE: ['GroupMembership', 'GroupInvite'],
  PROGRAM_ENDED: ['GroupProgram', 'GroupSeatAssignment'],
  PROGRAM_PURCHASED: ['GroupOfferPurchase', 'GroupOffer'],
  // A visita à academia é registro da academia, não dado de saúde (ADR 052, #390).
  RECEPTION_CHECKIN: ['GymVisit'],
};

/**
 * O que a regra pode guardar em `triggerParams`, por gatilho. Fechado: chave
 * fora da lista é 400, e por isso nenhuma condição sobre o aluno cabe aqui.
 */
export const TRIGGER_PARAM_KEYS: Record<AutomationTrigger, readonly string[]> = {
  MEMBER_JOINED: [],
  JOINED_VIA_INVITE: ['inviteId'],
  PROGRAM_ENDED: ['programId'],
  PROGRAM_PURCHASED: ['offerId'],
  RECEPTION_CHECKIN: [],
};

export const ACTION_PARAM_KEYS: Record<AutomationAction, readonly string[]> = {
  SEND_PLAN: ['templateId'],
  SEND_QUESTIONNAIRE: ['questionnaireId'],
  GRANT_SEAT: ['programId'],
};

/**
 * O check-in pelo QR da recepção (#390) ainda não está na main: o gatilho e a
 * porta (`AutomationService.emit`) existem, mas criar a regra é recusado até o
 * check-in chamar a porta. Ligar = tirar daqui e chamar `emit` no check-in.
 */
export const PENDING_TRIGGERS: readonly AutomationTrigger[] = [AutomationTrigger.RECEPTION_CHECKIN];

export const TRIGGER_PENDING_MESSAGE =
  'Este gatilho chega com o check-in pela recepção. Escolha outro por enquanto.';

export const MAX_AUTOMATION_NAME = 80;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function triggerReadsHealthData(trigger: AutomationTrigger): boolean {
  return TRIGGER_SOURCES[trigger].some((m) =>
    (HEALTH_DATA_MODELS as readonly string[]).includes(m),
  );
}

/**
 * Parâmetros fechados: só as chaves da lista, todas obrigatórias, todas ids.
 * Devolve um objeto novo, sem nada a mais do que entrou.
 */
export function parseParams(
  raw: unknown,
  keys: readonly string[],
  what: 'gatilho' | 'ação',
): Record<string, string> {
  const obj = raw ?? {};
  if (typeof obj !== 'object' || Array.isArray(obj)) {
    throw new BadRequestException(`Os parâmetros do ${what} não valem.`);
  }
  const entries = Object.entries(obj as Record<string, unknown>);
  for (const [k] of entries) {
    if (!keys.includes(k)) {
      throw new BadRequestException(`O ${what} não aceita "${k}".`);
    }
  }
  const out: Record<string, string> = {};
  for (const k of keys) {
    const v = (obj as Record<string, unknown>)[k];
    if (typeof v !== 'string' || !UUID.test(v)) {
      throw new BadRequestException(`Escolha o ${labelOfKey(k)}.`);
    }
    out[k] = v;
  }
  return out;
}

function labelOfKey(k: string): string {
  switch (k) {
    case 'inviteId':
      return 'link de convite';
    case 'programId':
      return 'programa';
    case 'offerId':
      return 'programa à venda';
    case 'templateId':
      return 'plano';
    case 'questionnaireId':
      return 'questionário';
    default:
      return k;
  }
}

export function parseTriggerParams(trigger: AutomationTrigger, raw: unknown) {
  if (triggerReadsHealthData(trigger)) {
    // Nunca acontece com a tabela acima; fica como trava para quem mudar a tabela.
    throw new BadRequestException('Nenhum gatilho usa dado de saúde.');
  }
  return parseParams(raw, TRIGGER_PARAM_KEYS[trigger], 'gatilho');
}

export function parseActionParams(action: AutomationAction, raw: unknown) {
  return parseParams(raw, ACTION_PARAM_KEYS[action], 'ação');
}

/** O evento de cada gatilho: com o índice único, uma vez por pessoa e regra. */
export function eventKeyOf(
  trigger: AutomationTrigger,
  ref: { programId?: string; purchaseId?: string; visitId?: string },
): string {
  switch (trigger) {
    case 'MEMBER_JOINED':
    case 'JOINED_VIA_INVITE':
      return 'joined';
    case 'PROGRAM_ENDED':
      return `program:${ref.programId}`;
    case 'PROGRAM_PURCHASED':
      return `purchase:${ref.purchaseId}`;
    case 'RECEPTION_CHECKIN':
      // Uma vez por pessoa: "ao entrar pelo QR" é a primeira visita, não toda visita.
      return 'checkin';
  }
}
