import {
  DEFAULT_PASSWORD_POLICY,
  normalizePasswordPolicy,
  socialTargets,
  type PasswordPolicy,
  type PublicSignInExperience,
  type SocialTarget,
} from '@fatia/api-client';

/**
 * A página pública da experiência de login do Logto, com cache de 5 minutos
 * (o `fetch` do Next junta as duas leituras abaixo numa só).
 */
async function loadSignInExperience(): Promise<PublicSignInExperience | null> {
  const endpoint = (process.env.LOGTO_ENDPOINT ?? '').replace(/\/+$/, '');
  if (!endpoint) return null;
  try {
    const res = await fetch(`${endpoint}/api/.well-known/sign-in-exp`, {
      next: { revalidate: 300 },
    } as RequestInit);
    if (!res.ok) return null;
    return (await res.json()) as PublicSignInExperience;
  } catch {
    return null;
  }
}

/**
 * Google e Apple que o Logto tem configurados, pela página pública da
 * experiência de login. Sem conector o botão some: `direct_sign_in` para um
 * conector inexistente cairia na tela de senha do Logto (ADR 050).
 */
export async function loadSocialTargets(): Promise<SocialTarget[]> {
  const exp = await loadSignInExperience();
  return exp ? socialTargets(exp) : [];
}

/**
 * A política de senha do Logto, para a tela avisar as regras enquanto a pessoa
 * digita e o servidor traduzir a recusa (#541, ADR 051). Sem o Logto, o padrão.
 */
export async function loadPasswordPolicy(): Promise<PasswordPolicy> {
  const exp = await loadSignInExperience();
  return exp ? normalizePasswordPolicy(exp.passwordPolicy) : DEFAULT_PASSWORD_POLICY;
}
