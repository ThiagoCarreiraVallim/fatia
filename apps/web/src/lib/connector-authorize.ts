import type { SocialTarget } from '@fatia/api-client';
import { logtoConfig } from './logto';

/**
 * O login do conector MCP pela tela do Fatia (#565, ADR 056).
 *
 * No `/oauth/authorize`, o facade da API manda o navegador a `/connect` com a
 * autorização que ele montou para o app MCP do Logto (`?authorize=`). A web
 * roda a Experience API contra ESSA autorização, no servidor, como no login da
 * web (ADR 054), e devolve o navegador ao callback do facade com `code` e
 * `state`; o facade segue como sempre (PKCE, `state`, código de uso único).
 *
 * A URL vem da barra de endereço, então é entrada de qualquer um. Só vale a
 * autorização do app MCP (`LOGTO_MCP_APP_ID`) no Logto desta web, com o
 * callback do facade (`NEXT_PUBLIC_API_URL` + `/oauth/callback`) como
 * `redirect_uri`: o `code` só pode ir para o facade, e o facade só o troca com
 * um `state` que ele mesmo criou.
 */
export interface ConnectorConfig {
  logtoEndpoint: string;
  appId: string;
  callbackUrl: string;
}

export interface ConnectorAuthorize {
  url: URL;
  state: string;
}

const MAX_LENGTH = 2048;

/** Os parâmetros que o facade manda; qualquer outro recusa a URL. */
const ALLOWED = new Set([
  'response_type',
  'client_id',
  'redirect_uri',
  'state',
  'code_challenge',
  'code_challenge_method',
  'scope',
  'resource',
  'prompt',
]);
const REQUIRED = ['client_id', 'redirect_uri', 'state', 'code_challenge'];

/** A configuração desta web, ou `null` sem `LOGTO_MCP_APP_ID` ou endereço da API. */
export function connectorConfig(): ConnectorConfig | null {
  const appId = process.env.LOGTO_MCP_APP_ID?.trim();
  const api = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!appId || !api) return null;
  try {
    return {
      logtoEndpoint: logtoConfig.endpoint,
      appId,
      callbackUrl: new URL('/oauth/callback', api).toString(),
    };
  } catch {
    return null;
  }
}

export function parseConnectorAuthorizeUrl(
  raw: unknown,
  config: ConnectorConfig | null,
): ConnectorAuthorize | null {
  if (!config || typeof raw !== 'string' || !raw || raw.length > MAX_LENGTH) return null;
  let url: URL;
  let endpoint: URL;
  try {
    url = new URL(raw);
    endpoint = new URL(config.logtoEndpoint);
  } catch {
    return null;
  }
  if (url.origin !== endpoint.origin || url.username || url.password || url.hash) return null;
  if (url.pathname !== `${endpoint.pathname.replace(/\/+$/, '')}/oidc/auth`) return null;

  const params = url.searchParams;
  for (const key of params.keys()) {
    if (!ALLOWED.has(key) || params.getAll(key).length !== 1) return null;
  }
  if (REQUIRED.some((key) => !params.get(key))) return null;
  if (params.get('response_type') !== 'code') return null;
  if (params.get('code_challenge_method') !== 'S256') return null;
  if (params.get('client_id') !== config.appId) return null;
  if (params.get('redirect_uri') !== config.callbackUrl) return null;

  return { url, state: params.get('state')! };
}

/** A autorização para a Experience API no servidor: `code` e `state` num HTML. */
export function formPostAuthorizeUrl(authorize: ConnectorAuthorize): string {
  const url = new URL(authorize.url);
  url.searchParams.set('response_mode', 'form_post');
  return url.toString();
}

/**
 * Google e Apple continuam no navegador, como no login da web: a mesma
 * autorização, direto ao conector social; o Logto volta sozinho ao callback.
 */
export function connectorSocialUrl(authorize: ConnectorAuthorize, target: SocialTarget): string {
  const url = new URL(authorize.url);
  url.searchParams.set('direct_sign_in', `social:${target}`);
  // Google e Apple vão pelo navegador: sem `login`, o Logto reaproveita a sessão que
  // ele tiver e entrega o código da conta dessa sessão, sem perguntar (revisão do #567).
  url.searchParams.set('prompt', 'login consent');
  return url.toString();
}

/** Para onde o navegador vai com o `code`: o callback do facade, e só com o `state` dele. */
export function connectorCallbackUrl(
  authorize: ConnectorAuthorize,
  result: { code: string; state: string },
): string {
  if (result.state !== authorize.state) throw new Error('connector state mismatch');
  const url = new URL(authorize.url.searchParams.get('redirect_uri')!);
  url.searchParams.set('code', result.code);
  url.searchParams.set('state', result.state);
  return url.toString();
}

/** A `/connect` com a autorização, para os links entre as telas do conector. */
export function connectHref(path: '/connect' | '/forgot-password', authorize: string): string {
  return `${path}?${new URLSearchParams({ authorize }).toString()}`;
}
