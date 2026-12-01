import { apiFetch } from './http';

/**
 * O assistente da equipe no painel (#411, Pn-36): conversas da equipe por
 * comunidade, só de quem perguntou, com cartões que só agem depois de
 * "Confirmar". Tipos iguais aos de `staff-assistant.types.ts` da API.
 */

export const STAFF_MESSAGE_MAX = 2000;

export type StaffQuotaState = 'ok' | 'near' | 'limit';

export interface StaffAssistantState {
  canUse: boolean;
  accepted: boolean;
  acceptedAt: string | null;
  ownerEnabled: boolean;
  isOwner: boolean;
  quota: { usedPercent: number; renewsOn: string; state: StaffQuotaState } | null;
  retentionDays: number;
  provider: string;
}

export interface StaffConversationItem {
  id: string;
  title: string;
  updatedAt: string;
}

export type StaffActionStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'FAILED';

export interface StaffAction {
  id: string;
  kind: 'send_plan';
  status: StaffActionStatus;
  plan: { id: string; title: string; kind: 'WORKOUT' | 'NUTRITION' };
  recipients: { membershipId: string; name: string }[];
  createdAt: string;
  decidedAt: string | null;
  error: string | null;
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

export type StaffCard =
  StaffAtRiskCard | StaffInvitesCard | { type: 'action'; action: StaffAction };

export interface StaffMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  steps: { tool: string; label: string; ok: boolean }[];
  cards: StaffCard[];
  createdAt: string;
}

export interface StaffConversation {
  id: string;
  title: string;
  messages: StaffMessage[];
}

export interface StaffTurn {
  conversationId: string;
  title: string;
  message: StaffMessage;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const base = (groupId: string) => `/api/groups/${groupId}/assistant`;

export const staffAssistantApi = {
  state: (groupId: string) => apiFetch<StaffAssistantState>(base(groupId)),
  accept: (groupId: string) =>
    apiFetch<StaffAssistantState>(`${base(groupId)}/consent`, json('POST')),
  list: (groupId: string, q?: string) =>
    apiFetch<StaffConversationItem[]>(
      `${base(groupId)}/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`,
    ),
  get: (groupId: string, id: string) =>
    apiFetch<StaffConversation>(`${base(groupId)}/conversations/${id}`),
  rename: (groupId: string, id: string, title: string) =>
    apiFetch<{ id: string; title: string }>(
      `${base(groupId)}/conversations/${id}`,
      json('PATCH', { title }),
    ),
  remove: (groupId: string, id: string) =>
    apiFetch<void>(`${base(groupId)}/conversations/${id}`, json('DELETE')),
  send: (groupId: string, input: { conversationId: string; message: string }) =>
    apiFetch<StaffTurn>(`${base(groupId)}/messages`, json('POST', input)),
  confirm: (groupId: string, actionId: string) =>
    apiFetch<StaffAction>(`${base(groupId)}/actions/${actionId}/confirm`, json('POST')),
  reject: (groupId: string, actionId: string) =>
    apiFetch<StaffAction>(`${base(groupId)}/actions/${actionId}/reject`, json('POST')),
};

/** As 4 sugestões do estado vazio (Pn-36). */
export const STAFF_SUGGESTIONS = [
  'Quem perdeu o ritmo?',
  'Quais convites ainda não foram aceitos?',
  'Quais planos temos na biblioteca?',
  'Manda o Mobilidade 15 min para quem está em risco',
] as const;

/** O que o painel "Ferramentas" mostra (Pn-36d). `ready: false` ainda não chegou. */
export const STAFF_TOOL_GROUPS: {
  key: 'read' | 'act' | 'open';
  title: string;
  hint: string;
  items: { label: string; hint?: string; ready: boolean }[];
}[] = [
  {
    key: 'read',
    title: 'Consultar',
    hint: 'não muda nada',
    items: [
      { label: 'Quem está em risco', hint: 'sem treino há 10 dias ou mais', ready: true },
      { label: 'Convites sem aceite', hint: 'há 2 dias ou mais', ready: true },
      { label: 'Planos da biblioteca', hint: 'para escolher o que mandar', ready: true },
      { label: 'Check-ins da semana', hint: 'só totais, grupos de 5 ou mais', ready: false },
      { label: 'Planos que terminam', hint: 'nos próximos 7 dias', ready: false },
      { label: 'Ficha de um membro', hint: 'só o que ele compartilha', ready: false },
      { label: 'Relatório do mês', hint: 'visitas, envios, ativação', ready: false },
    ],
  },
  {
    key: 'act',
    title: 'Agir',
    hint: 'sempre pede sua confirmação',
    items: [
      { label: 'Enviar plano da biblioteca', hint: 'para uma ou várias pessoas', ready: true },
      {
        label: 'Criar rascunho de plano',
        hint: 'treino ou alimentação, só para alguém',
        ready: false,
      },
      { label: 'Pedir avaliação', hint: 'com as medidas que você escolher', ready: false },
      { label: 'Mandar hábito ou questionário', ready: false },
      { label: 'Rascunho de aviso no mural', hint: 'você revisa antes de publicar', ready: false },
    ],
  },
  {
    key: 'open',
    title: 'Abrir',
    hint: 'leva você à tela certa',
    items: [
      { label: 'WhatsApp do membro', hint: 'com mensagem pronta para editar', ready: true },
      { label: 'Ficha', ready: true },
      { label: 'Editor de plano', ready: true },
    ],
  },
];

export const STAFF_NEVER =
  'Nunca faz: comparar corpo entre pessoas, mostrar grupo com menos de 5, ver categoria não compartilhada, mudar o que o aluno compartilha.';

/** "Hoje", "Esta semana" e "Antes", para a lista de conversas. */
export function staffConversationBucket(
  updatedAt: string,
  now: Date = new Date(),
): 'today' | 'week' | 'older' {
  const d = new Date(updatedAt);
  const inicioDoDia = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= inicioDoDia) return 'today';
  if (d.getTime() >= inicioDoDia - 6 * 86_400_000) return 'week';
  return 'older';
}

/** "renova 1 dez" a partir de AAAA-MM-DD. */
export function staffQuotaRenewsLabel(renewsOn: string): string {
  const [, m, d] = renewsOn.split('-').map(Number) as [number, number, number];
  const meses = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];
  return `renova ${d} ${meses[m - 1] ?? ''}`.trim();
}

/** Link do WhatsApp com a mensagem pronta (o número já vem só com dígitos). */
export function staffWhatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
