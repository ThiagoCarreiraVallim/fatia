import { configureApiClient, type ApiTransport } from '@fatia/api-client';

/**
 * Transporte do PWA.
 *
 * No web o access token **nunca chega ao navegador**: fica na sessão em cookie
 * `httpOnly`, e o proxy do Next (`src/app/api/proxy/[...path]/route.ts`) injeta
 * o `Authorization` no servidor. Por isso este transporte não tem `headers()` —
 * ele só reescreve o caminho e manda o cookie junto.
 *
 * Esse conhecimento vive aqui, e não em `@fatia/api-client`, de propósito: o app
 * nativo não tem proxy nenhum e faria a coisa errada se herdasse isto.
 */
export const webTransport: ApiTransport = {
  resolveUrl: (path) =>
    path.startsWith('/api/') ? `/api/proxy${path.slice('/api'.length)}` : path,

  requestInit: () => ({ credentials: 'include' }),

  // Sessão vencida: o proxy não consegue mais um access token (ou a API recusou
  // o JWT). Antes só registrava no console, e a pessoa ficava presa em telas de
  // "Não deu para carregar" com um "Tentar de novo" que nunca funciona. Agora
  // refaz o login e volta para onde estava. A trava de 60 s evita laço quando o
  // problema é configuração (LOGTO_AUDIENCE, por exemplo) e não sessão.
  onUnauthorized: ({ path, body }) => {
    if (typeof window === 'undefined') return;
    const source = (body as { source?: string } | null)?.source;
    console.error('[apiFetch] 401 — sessão pode ter expirado', {
      path,
      body,
      hint:
        source === 'proxy-no-token'
          ? 'Proxy não conseguiu obter access token do Logto (verifique LOGTO_AUDIENCE / faça sign-out + sign-in).'
          : 'Backend rejeitou o JWT (token inválido / expirado / audience errado).',
    });
    redirectToSignIn();
  },
};

const REAUTH_KEY = 'fatia:reauth-at';
const REAUTH_COOLDOWN_MS = 60_000;

/** Leva ao login do Logto com `next` = a tela atual, no máximo uma vez por minuto. */
export function redirectToSignIn(): void {
  try {
    const last = Number(window.sessionStorage.getItem(REAUTH_KEY) ?? 0);
    if (Date.now() - last < REAUTH_COOLDOWN_MS) return;
    window.sessionStorage.setItem(REAUTH_KEY, String(Date.now()));
  } catch {
    // Sem sessionStorage (modo privado antigo): segue sem a trava.
  }
  const next = window.location.pathname + window.location.search;
  window.location.assign(`/api/logto/sign-in?next=${encodeURIComponent(next)}`);
}

export function installWebApiTransport(): void {
  configureApiClient(webTransport);
}
