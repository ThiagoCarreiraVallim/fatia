import type { InviteLinkStatus, PublicCommunity } from '@fatia/api-client';
import { clientIpHeaders } from './client-ip';
import { API_BASE, isCommunitySlug, TOKEN } from './community-page';

/**
 * As leituras públicas do SSR (#416), sem token e com o IP do visitante
 * assinado (revisão #508). Teto (429), erro 5xx e API fora dão `unavailable`:
 * a página mostra um erro temporário, nunca "não encontrada" ou "inválido".
 */
export type Unavailable = 'unavailable';

function unavailable(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Slug privado, inexistente ou de demo: `null`, e a página responde igual. */
export async function fetchPublicCommunity(
  slug: string,
): Promise<PublicCommunity | null | Unavailable> {
  if (!isCommunitySlug(slug)) return null;
  try {
    const res = await fetch(`${API_BASE}/api/public/communities/${slug}`, {
      cache: 'no-store',
      headers: await clientIpHeaders(),
    });
    if (unavailable(res.status)) return 'unavailable';
    if (!res.ok) return null;
    return (await res.json()) as PublicCommunity;
  } catch {
    return 'unavailable';
  }
}

export async function fetchInviteState(
  token: string,
): Promise<InviteLinkStatus | { state: Unavailable; publicSlug: null; publicName: null }> {
  const invalid: InviteLinkStatus = { state: 'invalid', publicSlug: null, publicName: null };
  const down = { state: 'unavailable' as const, publicSlug: null, publicName: null };
  if (!TOKEN.test(token)) return invalid;
  try {
    const res = await fetch(`${API_BASE}/api/public/invites/${token}`, {
      cache: 'no-store',
      headers: await clientIpHeaders(),
    });
    if (unavailable(res.status)) return down;
    if (!res.ok) return invalid;
    return (await res.json()) as InviteLinkStatus;
  } catch {
    return down;
  }
}
