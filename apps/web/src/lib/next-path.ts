/**
 * Para onde voltar depois do login ou do assistente (`?next=`), e o cookie que
 * o guarda durante o vaivém pelo Logto.
 *
 * Só caminho relativo deste app: `//outro.site`, `/\outro.site` e URLs com
 * esquema viram `null`, senão o link de convite viraria um redirecionamento
 * aberto para qualquer lugar.
 */
export const NEXT_COOKIE = 'fatia_next';
export const NEXT_COOKIE_MAX_AGE_S = 10 * 60;

const MAX_LENGTH = 512;

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || raw.length > MAX_LENGTH) return null;
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  if (raw.includes('\\') || [...raw].some((c) => c.charCodeAt(0) < 0x20)) return null;
  return raw;
}

/** Os conectores sociais do login (Onb-01a e Onb-01b), lista fechada. */
export const SOCIAL_TARGETS = ['google', 'apple'] as const;
export type SocialTarget = (typeof SOCIAL_TARGETS)[number];

/**
 * Onde começa o login: as telas da própria web (#541, ADR 051) — `/login` para
 * entrar ou criar conta, `/forgot-password` para a senha. Só Google e Apple
 * passam por `/api/logto/sign-in`, que pula a tela do Logto e vai ao conector.
 */
export function signInHref(
  next: string | null,
  tela?: 'cadastro' | 'senha',
  options: { social?: SocialTarget } = {},
): string {
  const q = new URLSearchParams();
  if (options.social) {
    if (next) q.set('next', next);
    q.set('social', options.social);
    return `/api/logto/sign-in?${q.toString()}`;
  }
  if (!tela) q.set('modo', 'entrar');
  if (next) q.set('next', next);
  const qs = q.toString();
  const path = tela === 'senha' ? '/forgot-password' : '/login';
  return `${path}${qs ? `?${qs}` : ''}`;
}
