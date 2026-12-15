/**
 * Sonda do refresh token do conector MCP (#565), contra um Logto de verdade.
 *
 * Abre a autorização do app MCP do Logto como o facade abre, entra com e-mail e
 * senha pela Experience API, troca o `code` no `/oidc/token` com o segredo do
 * app e mostra se veio `refresh_token`. Depois testa a renovação: em série
 * (girando o token) e em paralelo (dois pedidos com o mesmo token, como um
 * cliente que renova duas vezes ao mesmo tempo).
 *
 *   set -a && . ./.env && set +a
 *   PROBE_EMAIL=demo@fatia.local PROBE_PASSWORD=… PROBE_PROMPT='login consent' \
 *     pnpm exec tsx scripts/mcp-refresh-probe.ts
 *
 * `PROBE_PROMPT` vazio reproduz o authorize do facade antes da #565 (sem
 * `prompt`). Nunca aponte para o Logto de produção: o teste de corrida revoga a
 * concessão da conta usada.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  createExperienceClient,
  signInWithPassword,
} from '../packages/api-client/src/auth-experience';

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`defina ${k}`);
  return v;
};

const endpoint = env('LOGTO_ENDPOINT').replace(/\/+$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(endpoint)) {
  throw new Error(`só contra Logto local: ${endpoint}`);
}
const appId = env('LOGTO_MCP_APP_ID');
const appSecret = env('LOGTO_MCP_APP_SECRET');
const audience = env('LOGTO_AUDIENCE');
const callback = process.env.PROBE_CALLBACK ?? 'http://localhost:3000/oauth/callback';
const prompt = process.env.PROBE_PROMPT ?? '';

async function token(body: Record<string, string>) {
  const res = await fetch(`${endpoint}/oidc/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`,
    },
    body: new URLSearchParams(body).toString(),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

const show = (t: { status: number; json: Record<string, unknown> }) => ({
  status: t.status,
  keys: Object.keys(t.json).sort(),
  error: t.json.error,
  error_description: t.json.error_description,
  scope: t.json.scope,
  expires_in: t.json.expires_in,
  has_refresh_token: typeof t.json.refresh_token === 'string',
});

async function main() {
  if (process.env.PROBE_RT) return race(process.env.PROBE_RT);
  const verifier = randomBytes(48).toString('base64url');
  const url = new URL(`${endpoint}/oidc/auth`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('response_mode', 'form_post');
  url.searchParams.set('client_id', appId);
  url.searchParams.set('redirect_uri', callback);
  url.searchParams.set('state', randomBytes(16).toString('hex'));
  url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('scope', process.env.PROBE_SCOPE ?? 'openid offline_access');
  url.searchParams.set('resource', audience);
  if (prompt) url.searchParams.set('prompt', prompt);

  const { code } = await signInWithPassword(createExperienceClient({ endpoint }), {
    authorizeUrl: url.toString(),
    email: env('PROBE_EMAIL'),
    password: env('PROBE_PASSWORD'),
  });
  const first = await token({
    grant_type: 'authorization_code',
    code,
    redirect_uri: callback,
    code_verifier: verifier,
    resource: audience,
  });
  console.log(`prompt=${JSON.stringify(prompt)} authorization_code →`, show(first));
  const rt = first.json.refresh_token;
  if (typeof rt !== 'string') return;
  if (process.env.PROBE_PRINT_RT) {
    console.log(`RT=${rt}`);
    return;
  }

  const refreshScope = process.env.PROBE_REFRESH_SCOPE;
  const serial = await token({
    grant_type: 'refresh_token',
    refresh_token: rt,
    resource: audience,
    ...(refreshScope ? { scope: refreshScope } : {}),
  });
  console.log('refresh em série →', show(serial), 'girou:', serial.json.refresh_token !== rt);
  const rt2 = (serial.json.refresh_token as string | undefined) ?? rt;

  const again = await token({ grant_type: 'refresh_token', refresh_token: rt, resource: audience });
  console.log('refresh com o token velho (já girado) →', show(again));

  if (process.env.PROBE_RACE) await race(rt2);
}

/** Dois refresh ao mesmo tempo com o mesmo token; depois, o token de quem ganhou. */
async function race(rt2: string) {
  if (process.env.PROBE_REUSE) {
    // Um cliente que perdeu a resposta da rotação e tenta de novo com o token velho.
    const rotated = await token({
      grant_type: 'refresh_token',
      refresh_token: rt2,
      resource: audience,
    });
    console.log('rotação →', show(rotated), 'girou:', rotated.json.refresh_token !== rt2);
    await new Promise((r) => setTimeout(r, Number(process.env.PROBE_REUSE) * 1000));
    const retry = await token({
      grant_type: 'refresh_token',
      refresh_token: rt2,
      resource: audience,
    });
    console.log(`de novo com o token velho, ${process.env.PROBE_REUSE}s depois →`, show(retry));
    const fresh = await token({
      grant_type: 'refresh_token',
      refresh_token: rotated.json.refresh_token as string,
      resource: audience,
    });
    console.log('com o token novo, depois do reuso →', show(fresh));
    return;
  }
  {
    const [a, b] = await Promise.all([
      token({ grant_type: 'refresh_token', refresh_token: rt2, resource: audience }),
      token({ grant_type: 'refresh_token', refresh_token: rt2, resource: audience }),
    ]);
    console.log('refresh em paralelo →', show(a), show(b));
    console.log(
      'giraram:',
      [a, b].map((r) => typeof r.json.refresh_token === 'string' && r.json.refresh_token !== rt2),
    );
    const winner = [a, b].find((r) => typeof r.json.refresh_token === 'string');
    if (winner) {
      const after = await token({
        grant_type: 'refresh_token',
        refresh_token: winner.json.refresh_token as string,
        resource: audience,
      });
      console.log('refresh com o token do vencedor →', show(after));
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
