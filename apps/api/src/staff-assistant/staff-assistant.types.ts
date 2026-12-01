import type { StaffActionStatus } from '@prisma/client';
import type { QuotaState } from '../integrations/api-key';

/** As conversas do assistente da equipe ficam 90 dias (Pn-36, DATA_RETENTION.md). */
export const STAFF_CONVERSATION_RETENTION_DAYS = 90;

/** Um cartão pendente vale um dia: depois disso a equipe pede de novo. */
export const STAFF_ACTION_TTL_MS = 24 * 60 * 60 * 1000;

/** Quantas mensagens antigas vão ao agente a cada turno. */
export const STAFF_HISTORY_LIMIT = 20;

export const STAFF_MESSAGE_MAX = 2000;

/** O teto padrão do mês por comunidade, em micro-dólares (US$ 5). */
export const STAFF_MONTHLY_MICROS_DEFAULT = 5_000_000;

/** Quanto um turno reserva da cota antes de rodar (US$ 0,05), acertado depois pelo custo real. */
export const STAFF_TURN_RESERVE_MICROS_DEFAULT = 50_000;

export interface StaffQuotaView {
  /** 0 a 100. */
  usedPercent: number;
  /** AAAA-MM-DD, o dia 1 do mês seguinte no fuso da comunidade. */
  renewsOn: string;
  state: QuotaState;
}

export interface StaffAssistantState {
  /** O papel usa o assistente (`assistant.use`). Falso: o estado "sem acesso". */
  canUse: boolean;
  /** Quem pergunta já aceitou (Pn-36b). */
  accepted: boolean;
  acceptedAt: Date | null;
  /** O dono já ligou: só depois disso o resto da equipe aceita. */
  ownerEnabled: boolean;
  isOwner: boolean;
  quota: StaffQuotaView | null;
  retentionDays: number;
  /** Quem processa a mensagem, como no aceite do chat do aluno. */
  provider: string;
}

export interface StaffConversationItem {
  id: string;
  title: string;
  updatedAt: Date;
}

export interface StaffRecipient {
  membershipId: string;
  name: string;
}

export interface StaffActionView {
  id: string;
  kind: 'send_plan';
  status: StaffActionStatus;
  plan: { id: string; title: string; kind: 'WORKOUT' | 'NUTRITION' };
  recipients: StaffRecipient[];
  createdAt: Date;
  decidedAt: Date | null;
  /** Por que falhou, quando falhou. */
  error: string | null;
  /** Venceu sem decisão (24 h). */
  expired: boolean;
}

export interface StaffAtRiskCard {
  type: 'at_risk';
  riskDays: number;
  rows: {
    membershipId: string;
    name: string;
    days: number;
    signal: string;
    whatsapp: string | null;
  }[];
}

export interface StaffInvitesCard {
  type: 'invites';
  rows: { email: string; status: string; days: number }[];
}

export type StaffCard = StaffAtRiskCard | StaffInvitesCard | { type: 'action'; actionId: string };

/** O cartão como a tela recebe: a ação vem do banco, com o estado de agora. */
export type StaffCardView =
  StaffAtRiskCard | StaffInvitesCard | { type: 'action'; action: StaffActionView };

export interface StaffStepView {
  tool: string;
  label: string;
  ok: boolean;
}

export interface StaffMessageView {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  steps: StaffStepView[];
  cards: StaffCardView[];
  createdAt: Date;
}

export interface StaffConversationView {
  id: string;
  title: string;
  messages: StaffMessageView[];
}

export interface StaffTurnView {
  conversationId: string;
  title: string;
  message: StaffMessageView;
}

/** O que a tool devolve ao agente: `result` vai ao modelo, `card` só à tela. */
export interface StaffToolResult {
  label: string;
  result: unknown;
  card?: StaffCard;
}
