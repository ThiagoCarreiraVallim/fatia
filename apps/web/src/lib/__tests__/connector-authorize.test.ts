import { describe, expect, it } from 'vitest';
import {
  connectorCallbackUrl,
  connectorSocialUrl,
  formPostAuthorizeUrl,
  parseConnectorAuthorizeUrl,
  type ConnectorConfig,
} from '../connector-authorize';

/**
 * A URL de autorização que o facade do MCP manda para a `/connect` (#565, ADR
 * 056). A web roda a Experience API contra ela e devolve o navegador ao
 * callback do facade; por isso só aceita a autorização do app MCP do Logto com
 * o callback do facade — nada que leve o `code` a outro lugar.
 */
const CONFIG: ConnectorConfig = {
  logtoEndpoint: 'https://auth.fatia.test',
  appId: 'mcp-app',
  callbackUrl: 'https://api.fatia.test/oauth/callback',
};

function facadeUrl(overrides: Record<string, string | null> = {}): string {
  const url = new URL('https://auth.fatia.test/oidc/auth');
  const params: Record<string, string | null> = {
    response_type: 'code',
    client_id: 'mcp-app',
    redirect_uri: 'https://api.fatia.test/oauth/callback',
    state: 'a'.repeat(48),
    code_challenge: 'b'.repeat(43),
    code_challenge_method: 'S256',
    scope: 'openid offline_access',
    resource: 'https://api.fatia.test',
    prompt: 'consent',
    ...overrides,
  };
  for (const [k, v] of Object.entries(params)) if (v !== null) url.searchParams.set(k, v);
  return url.toString();
}

describe('parseConnectorAuthorizeUrl', () => {
  it('aceita a autorização do facade como ele a monta', () => {
    const parsed = parseConnectorAuthorizeUrl(facadeUrl(), CONFIG);
    expect(parsed?.state).toBe('a'.repeat(48));
    expect(parsed?.url.searchParams.get('client_id')).toBe('mcp-app');
  });

  it.each([
    ['outro host', facadeUrl().replace('auth.fatia.test', 'auth.evil.test')],
    ['http em vez de https', facadeUrl().replace('https://auth', 'http://auth')],
    ['outro caminho', facadeUrl().replace('/oidc/auth', '/oidc/token')],
    ['outro app', facadeUrl({ client_id: 'web-app' })],
    ['callback de outro lugar', facadeUrl({ redirect_uri: 'https://evil.test/oauth/callback' })],
    [
      'callback com sufixo',
      facadeUrl({ redirect_uri: 'https://api.fatia.test/oauth/callback?x=1' }),
    ],
    ['sem state', facadeUrl({ state: null })],
    ['sem PKCE', facadeUrl({ code_challenge: null })],
    ['PKCE plain', facadeUrl({ code_challenge_method: 'plain' })],
    ['implicit', facadeUrl({ response_type: 'token' })],
    ['parâmetro desconhecido', facadeUrl({ request_uri: 'https://evil.test/req' })],
    ['parâmetro repetido', `${facadeUrl()}&redirect_uri=https%3A%2F%2Fevil.test%2Fcb`],
    ['com credencial na URL', facadeUrl().replace('https://', 'https://u:p@')],
    ['com fragmento', `${facadeUrl()}#x`],
    ['não é URL', 'javascript:alert(1)'],
    ['vazio', ''],
    ['grande demais', facadeUrl({ scope: 'x'.repeat(4000) })],
  ])('recusa: %s', (_name, raw) => {
    expect(parseConnectorAuthorizeUrl(raw, CONFIG)).toBeNull();
  });

  it('sem a configuração do conector, recusa tudo', () => {
    expect(parseConnectorAuthorizeUrl(facadeUrl(), null)).toBeNull();
  });
});

describe('as URLs derivadas', () => {
  const parsed = parseConnectorAuthorizeUrl(facadeUrl(), CONFIG)!;

  it('o servidor roda a Experience API com form_post, sem mudar o resto', () => {
    const url = new URL(formPostAuthorizeUrl(parsed));
    expect(url.searchParams.get('response_mode')).toBe('form_post');
    expect(url.searchParams.get('state')).toBe(parsed.state);
    expect(url.searchParams.get('redirect_uri')).toBe(CONFIG.callbackUrl);
  });

  it('Google e Apple vão ao Logto no navegador, direto ao conector', () => {
    const url = new URL(connectorSocialUrl(parsed, 'google'));
    expect(url.origin).toBe('https://auth.fatia.test');
    expect(url.searchParams.get('direct_sign_in')).toBe('social:google');
    expect(url.searchParams.has('response_mode')).toBe(false);
  });

  it('o navegador volta ao callback do facade com o code e o state da autorização', () => {
    const url = new URL(connectorCallbackUrl(parsed, { code: 'c0de', state: parsed.state }));
    expect(url.origin + url.pathname).toBe(CONFIG.callbackUrl);
    expect(url.searchParams.get('code')).toBe('c0de');
    expect(url.searchParams.get('state')).toBe(parsed.state);
  });

  it('um state que não é o da autorização não volta a lugar nenhum', () => {
    expect(() => connectorCallbackUrl(parsed, { code: 'c0de', state: 'outro' })).toThrow();
  });
});
