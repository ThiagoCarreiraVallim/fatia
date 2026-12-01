import { apiFetch } from './http';
import type { GroupKind } from './community-admin';
import type { GroupRole } from './community';
import type { ShareScope } from './sharing';

/**
 * Página pública da comunidade (`fat.ia.br/<slug>`) e estado do link de
 * convite (#416). As leituras públicas são feitas no servidor da web, sem
 * token; aqui ficam os tipos e as duas rotas da equipe.
 */
export interface PublicCommunity {
  slug: string;
  name: string;
  description: string | null;
  kind: GroupKind | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  brandColor: string | null;
  entry: 'open' | 'approval' | 'invite';
  /** `null` abaixo de 5 pessoas (MIN_CELL): a página diz "nova". */
  members: number | null;
  plansCount: number;
  challengesActive: number;
  proPaid: boolean;
  plans: { title: string; kind: 'WORKOUT' | 'NUTRITION'; level: string | null }[];
  challenge: { title: string; metric: string; startsAt: string; endsAt: string } | null;
  team: { name: string; role: GroupRole }[];
  requiredScopes: ShareScope[];
}

export type PublishChecklistKey = 'cover' | 'description' | 'public' | 'entry' | 'content';

export interface CommunityPageStaff {
  groupId: string;
  visits30d: number;
  joins30d: number;
  checklist: { key: PublishChecklistKey; done: boolean }[];
  publicProfile: boolean;
  canEdit: boolean;
}

export type InviteLinkState = 'valid' | 'invalid' | 'expired' | 'revoked' | 'used';

export interface InviteLinkStatus {
  state: InviteLinkState;
  /** O slug da página, só quando a comunidade é pública. */
  publicSlug: string | null;
  /** O nome, só quando a comunidade é pública (Si-02 mostra o cartão dela). */
  publicName: string | null;
}

export const communityPageApi = {
  staff: (slug: string) =>
    apiFetch<CommunityPageStaff>(`/api/community-pages/${encodeURIComponent(slug)}/staff`),
  setPublicProfile: (groupId: string, on: boolean) =>
    apiFetch<{ publicProfile: boolean }>(
      `/api/community-pages/by-group/${groupId}/public-profile`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ on }),
      },
    ),
};
