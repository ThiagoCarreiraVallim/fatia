import { describe, expect, it } from 'vitest';
import {
  connectorSocialUrl,
  parseConnectorAuthorizeUrl,
  type ConnectorConfig,
} from '../connector-authorize';

/**
 * Revisão adversarial do #567. Google e Apple na `/connect` vão ao Logto pelo
 * navegador, com a autorização do facade (`prompt=consent`). Se o navegador
 * ainda tem sessão no Logto — o login social da web passa pelo navegador e
 * deixa o cookie `_session` em auth.<domínio> —, o oidc-provider pula o login,
 * ignora o `direct_sign_in` e emite o `code` da conta dessa sessão. Conferido no
 * Logto local: `prompt=consent` → 303 `/consent` → callback do facade com code,
 * sem tela de login; `prompt=login consent` → `/direct/social/google`.
 * Quem clica em "Google" no computador compartilhado conecta a IA à conta de
 * outra pessoa, contra o que a ADR 056 promete ("digita a conta que vai
 * conectar (pode ser outra)").
 */
const CONFIG: ConnectorConfig = {
  logtoEndpoint: 'https://auth.fatia.test',
  appId: 'mcp-app',
  callbackUrl: 'https://api.fatia.test/oauth/callback',
};

function facadeUrl(): string {
  const url = new URL('https://auth.fatia.test/oidc/auth');
  for (const [k, v] of Object.entries({
    response_type: 'code',
    client_id: 'mcp-app',
    redirect_uri: 'https://api.fatia.test/oauth/callback',
    state: 'a'.repeat(48),
    code_challenge: 'b'.repeat(43),
    code_challenge_method: 'S256',
    scope: 'openid offline_access',
    resource: 'https://api.fatia.test',
    prompt: 'consent',
  }))
    url.searchParams.set(k, v);
  return url.toString();
}

describe('connectorSocialUrl (revisão #567)', () => {
  it.each(['google', 'apple'] as const)(
    '%s pede login de novo: não reaproveita a sessão do Logto que o navegador tenha',
    (target) => {
      const connect = parseConnectorAuthorizeUrl(facadeUrl(), CONFIG)!;
      const url = new URL(connectorSocialUrl(connect, target));
      expect(url.searchParams.get('direct_sign_in')).toBe(`social:${target}`);
      expect(url.searchParams.get('prompt')?.split(' ')).toEqual(
        expect.arrayContaining(['login', 'consent']),
      );
    },
  );
});
