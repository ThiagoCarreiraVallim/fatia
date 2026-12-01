import { apiFetch } from './http';

/**
 * Automações da equipe (#409, Pn-31): "quando acontece algo, o Fatia faz a
 * próxima tarefa". Tipos, chamadas e textos, iguais na web e no app. Quem
 * decide o que vale (comunidade, vínculo, assento) é a API.
 */

export type AutomationTrigger =
  | 'MEMBER_JOINED'
  | 'JOINED_VIA_INVITE'
  | 'PROGRAM_ENDED'
  | 'PROGRAM_PURCHASED'
  | 'RECEPTION_CHECKIN';
export type AutomationAction = 'SEND_PLAN' | 'SEND_QUESTIONNAIRE' | 'GRANT_SEAT';

export interface AutomationTarget {
  id: string;
  name: string;
}

export interface Automation {
  id: string;
  name: string | null;
  trigger: AutomationTrigger;
  triggerParams: Record<string, string>;
  triggerTarget: AutomationTarget | null;
  action: AutomationAction;
  actionParams: Record<string, string>;
  actionTarget: AutomationTarget | null;
  enabled: boolean;
  pausedAt: string | null;
  pausedBy: { name: string } | null;
  runCount: number;
  failedCount: number;
  failures: Array<{ memberName: string; error: string; at: string }>;
  createdBy: { name: string } | null;
  createdAt: string;
}

export interface AutomationOptions {
  invites: AutomationTarget[];
  programs: Array<AutomationTarget & { endsAt: string }>;
  offers: AutomationTarget[];
  templates: AutomationTarget[];
  questionnaires: AutomationTarget[];
  canGrantSeat: boolean;
}

export interface AutomationInput {
  name?: string | null;
  trigger: AutomationTrigger;
  triggerParams?: Record<string, string>;
  action: AutomationAction;
  actionParams?: Record<string, string>;
  confirmSeatCost?: boolean;
}

const base = (groupId: string) => `/api/groups/${groupId}/automations`;

export const automationsApi = {
  list: (groupId: string) => apiFetch<Automation[]>(base(groupId)),
  options: (groupId: string) => apiFetch<AutomationOptions>(`${base(groupId)}/options`),
  create: (groupId: string, input: AutomationInput) =>
    apiFetch<Automation>(base(groupId), { method: 'POST', body: JSON.stringify(input) }),
  update: (groupId: string, id: string, input: Partial<AutomationInput>) =>
    apiFetch<Automation>(`${base(groupId)}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  pause: (groupId: string, id: string) =>
    apiFetch<Automation>(`${base(groupId)}/${id}/pause`, { method: 'POST' }),
  resume: (groupId: string, id: string) =>
    apiFetch<Automation>(`${base(groupId)}/${id}/resume`, { method: 'POST' }),
  remove: (groupId: string, id: string) =>
    apiFetch<{ removed: true }>(`${base(groupId)}/${id}`, { method: 'DELETE' }),
};

/** O que a tela oferece: os 4 da prancha e o check-in pelo QR da recepção (#390). */
export const AUTOMATION_TRIGGERS: Array<{
  key: AutomationTrigger;
  label: string;
  /** O parâmetro que o gatilho pede, se pede. */
  param: 'inviteId' | 'programId' | 'offerId' | null;
  icon: 'users' | 'qr' | 'layers' | 'gift';
}> = [
  { key: 'MEMBER_JOINED', label: 'Entrou na comunidade', param: null, icon: 'users' },
  { key: 'JOINED_VIA_INVITE', label: 'Entrou pelo link', param: 'inviteId', icon: 'qr' },
  {
    key: 'RECEPTION_CHECKIN',
    label: 'Entrou pelo QR da recepção',
    param: null,
    icon: 'qr',
  },
  { key: 'PROGRAM_ENDED', label: 'Programa terminou', param: 'programId', icon: 'layers' },
  { key: 'PROGRAM_PURCHASED', label: 'Comprou um programa', param: 'offerId', icon: 'gift' },
];

export const AUTOMATION_ACTIONS: Array<{
  key: AutomationAction;
  label: string;
  param: 'templateId' | 'questionnaireId' | 'programId';
  icon: 'dumbbell' | 'send' | 'crown';
}> = [
  { key: 'SEND_PLAN', label: 'Enviar plano', param: 'templateId', icon: 'dumbbell' },
  {
    key: 'SEND_QUESTIONNAIRE',
    label: 'Enviar questionário',
    param: 'questionnaireId',
    icon: 'send',
  },
  { key: 'GRANT_SEAT', label: 'Dar assento PRO', param: 'programId', icon: 'crown' },
];

export const AUTOMATION_COPY = {
  title: 'Automações',
  subtitle: 'Quando acontece algo, o Fatia faz a próxima tarefa.',
  newButton: 'Nova automação',
  emptyTitle: 'Nenhuma automação',
  emptyBody:
    'Ex.: quando alguém entra pelo QR da recepção, enviar a Anamnese. Economiza o trabalho repetido.',
  emptyCta: 'Criar automação',
  catalogTitle: 'Gatilhos e ações disponíveis',
  catalogBody:
    'Quando: entrou na comunidade · entrou pelo link X · entrou pelo QR da recepção (check-in) · programa terminou · comprou um programa. Então: enviar plano · enviar questionário · dar assento. Conversas ficam no WhatsApp de vocês. Nenhum gatilho usa dado de saúde.',
  when: 'quando',
  then: 'então',
  seatCost:
    'Cada assento dado é cobrado na fatura dos assentos, no preço do programa. Só sai enquanto houver assento livre.',
  noLinkHint: 'O plano e o questionário saem em seu nome, para quem liberou o acompanhamento.',
} as const;

/** "Entrou pelo link “QR · recepção”": o gatilho com o alvo, como no cartão. */
export function automationWhen(a: Pick<Automation, 'trigger' | 'triggerTarget'>): string {
  const alvo = a.triggerTarget?.name;
  switch (a.trigger) {
    case 'MEMBER_JOINED':
      return 'Entrou na comunidade';
    case 'JOINED_VIA_INVITE':
      return alvo ? `Entrou pelo link “${alvo}”` : 'Entrou por um link apagado';
    case 'PROGRAM_ENDED':
      return alvo ? `Programa “${alvo}” terminou` : 'Programa terminou';
    case 'PROGRAM_PURCHASED':
      return alvo ? `Comprou o programa “${alvo}”` : 'Comprou um programa';
    case 'RECEPTION_CHECKIN':
      return 'Entrou pelo QR da recepção';
  }
}

/** "Enviar o plano Iniciante da Helena": a ação com o alvo. */
export function automationThen(a: Pick<Automation, 'action' | 'actionTarget'>): string {
  const alvo = a.actionTarget?.name;
  switch (a.action) {
    case 'SEND_PLAN':
      return alvo ? `Enviar o plano ${alvo}` : 'Enviar um plano apagado';
    case 'SEND_QUESTIONNAIRE':
      return alvo ? `Enviar o questionário ${alvo}` : 'Enviar um questionário apagado';
    case 'GRANT_SEAT':
      return alvo ? `Dar assento PRO pelo período de ${alvo}` : 'Dar assento PRO pelo período';
  }
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "rodou 12 vezes" ou "pausada por Bruno em 2 nov". */
export function automationStatus(
  a: Pick<Automation, 'enabled' | 'runCount' | 'pausedAt' | 'pausedBy'>,
  timeZone = 'America/Sao_Paulo',
): string {
  if (!a.enabled) {
    const quem = a.pausedBy?.name.split(' ')[0];
    const quando = a.pausedAt ? shortDay(a.pausedAt, timeZone) : null;
    return ['pausada', quem ? `por ${quem}` : null, quando ? `em ${quando}` : null]
      .filter(Boolean)
      .join(' ');
  }
  if (a.runCount === 0) return 'ainda não rodou';
  return a.runCount === 1 ? 'rodou 1 vez' : `rodou ${a.runCount} vezes`;
}

function shortDay(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    day: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date(iso));
  const dia = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  const mes = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  return `${dia} ${MESES[mes - 1]}`;
}

/** O que falta no formulário para salvar, ou nulo. */
export function automationDraftError(
  draft: AutomationInput,
  needsSeatConfirm = true,
): string | null {
  const t = AUTOMATION_TRIGGERS.find((x) => x.key === draft.trigger);
  const a = AUTOMATION_ACTIONS.find((x) => x.key === draft.action);
  if (!t) return 'Escolha o gatilho.';
  if (!a) return 'Escolha a ação.';
  if (t.param && !draft.triggerParams?.[t.param]) {
    return t.param === 'inviteId'
      ? 'Escolha o link de convite.'
      : t.param === 'offerId'
        ? 'Escolha o programa à venda.'
        : 'Escolha o programa.';
  }
  if (!draft.actionParams?.[a.param]) {
    return a.param === 'templateId'
      ? 'Escolha o plano.'
      : a.param === 'questionnaireId'
        ? 'Escolha o questionário.'
        : 'Escolha o programa.';
  }
  if (draft.action === 'GRANT_SEAT' && needsSeatConfirm && !draft.confirmSeatCost) {
    return 'Confirme que cada assento dado é cobrado.';
  }
  return null;
}

/** Ativas e pausadas, como o filtro Estado. */
export type AutomationFilter = 'all' | 'active' | 'paused';

export function filterAutomations(list: Automation[], f: AutomationFilter): Automation[] {
  if (f === 'active') return list.filter((a) => a.enabled);
  if (f === 'paused') return list.filter((a) => !a.enabled);
  return list;
}
