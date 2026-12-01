import type {
  InviteLinkState,
  InviteLinkStatus,
  PublicCommunity,
  PublishChecklistKey,
} from '@fatia/api-client';
import { signInHref } from './next-path';

/**
 * A página pública da comunidade (`fat.ia.br/<slug>`) e a tela do link de
 * convite (`/c/<token>`), #416. As leituras são do servidor e sem token: quem
 * abre ainda pode não ter conta. As rotas da API são públicas e têm teto por IP.
 */
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
/** O mesmo formato do slug da API (`SlugParamDto`): o resto nem vai à rede. */
const SLUG = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** O site (`fat.ia.br`), dono do menu e do rodapé. */
export const SITE_URL = (process.env.SITE_URL ?? 'https://fat.ia.br').replace(/\/$/, '');

export function isCommunitySlug(raw: string): boolean {
  return SLUG.test(raw);
}

/** Slug privado, inexistente, de demo ou API fora: `null`, e a página responde igual. */
export async function fetchPublicCommunity(slug: string): Promise<PublicCommunity | null> {
  if (!isCommunitySlug(slug)) return null;
  try {
    const res = await fetch(`${API_BASE}/api/public/communities/${slug}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicCommunity;
  } catch {
    return null;
  }
}

/** API fora do ar conta como inválido: a tela não promete o que não sabe. */
export async function fetchInviteState(token: string): Promise<InviteLinkStatus> {
  const invalid: InviteLinkStatus = { state: 'invalid', publicSlug: null };
  if (!TOKEN.test(token)) return invalid;
  try {
    const res = await fetch(`${API_BASE}/api/public/invites/${token}`, { cache: 'no-store' });
    if (!res.ok) return invalid;
    return (await res.json()) as InviteLinkStatus;
  } catch {
    return invalid;
  }
}

/** A URL da API para o navegador mandar a visita (beacon). */
export function visitUrl(slug: string): string {
  return `${API_BASE}/api/public/communities/${slug}/visits`;
}

export function entryCopy(e: PublicCommunity['entry']): { cta: string | null; line: string } {
  if (e === 'open') {
    return { cta: 'Entrar na comunidade', line: 'Você entra na hora com a sua conta Fatia.' };
  }
  if (e === 'approval') return { cta: 'Pedir para entrar', line: 'O dono aprova o seu pedido.' };
  return { cta: null, line: 'Esta comunidade só recebe por convite. Peça o link à equipe.' };
}

/**
 * A folha "Tenho código" do app (`/community?join=1&code=`) já procura pelo
 * slug, pede o consentimento e grava a entrada como "página pública". Quem
 * está fora cria a conta (Onb-01b) e volta direto para ela.
 */
export function joinHref(slug: string, signedIn: boolean): string {
  const target = `/community?join=1&code=${slug}`;
  return signedIn ? target : signInHref(target, 'cadastro');
}

export function membersLabel(n: number | null): { value: string; label: string } {
  return n === null
    ? { value: 'Nova', label: 'comunidade' }
    : { value: n.toLocaleString('pt-BR'), label: n === 1 ? 'membro' : 'membros' };
}

export function inviteStateCopy(s: Exclude<InviteLinkState, 'valid'>): {
  title: string;
  text: string;
} {
  switch (s) {
    case 'expired':
      return {
        title: 'Este convite venceu',
        text: 'O prazo do link acabou. Peça um novo à equipe.',
      };
    case 'revoked':
      return {
        title: 'Este convite foi cancelado',
        text: 'A equipe cancelou este link. Peça um novo a quem convidou você.',
      };
    case 'used':
      return {
        title: 'Este convite já foi usado',
        text: 'As vagas deste link acabaram. Peça um novo à equipe.',
      };
    default:
      return {
        title: 'Código ou link inválido',
        text: 'Confira se o link chegou inteiro ou peça um novo à equipe.',
      };
  }
}

/**
 * "Pronta para publicar n/5" (Si-01). A prancha não fecha os itens; a issue
 * recomenda capa, descrição, endereço, regra de entrada e um plano ou desafio.
 * O endereço (slug) sempre existe, então o item vira "Visível ao público".
 */
export const CHECKLIST_LABEL: Record<PublishChecklistKey, string> = {
  cover: 'Capa',
  description: 'Descrição',
  public: 'Visível ao público',
  entry: 'Entrada aberta ou com aprovação',
  content: '1 plano ou desafio',
};

export const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Dono',
  ADMIN: 'Administração',
  PROFESSIONAL: 'Profissional',
  CREATOR: 'Criador',
  RECEPTION: 'Recepção',
  MEMBER: 'Membro',
};

export const SCOPE_LABEL: Record<string, string> = {
  WORKOUT: 'Treino',
  NUTRITION: 'Alimentação',
  BODY: 'Corpo',
  HABITS: 'Hábitos',
  GOALS: 'Metas',
  MEAL_PHOTOS: 'Fotos das refeições',
};
