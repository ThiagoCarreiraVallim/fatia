/**
 * Revisão do #567: Google/Apple na /connect reaproveitam a sessão do Logto que
 * o navegador tenha. SÓ contra o Logto local.
 *
 *   set -a && . ./.env && set +a
 *   pnpm exec tsx scripts/review-567-session-reuse-probe.ts            # prompt=consent (o do facade)
 *   P2='login consent' pnpm exec tsx scripts/review-567-session-reuse-probe.ts
 *
 * 1) A conta demo entra pela autorização da web num jar (o mesmo cookie
 *    `_session` que o login social da web deixa no navegador).
 * 2) Com o mesmo jar, a autorização do conector como a /connect manda ao clicar
 *    em Google (`direct_sign_in=social:google`). Com `prompt=consent`, o Logto
 *    pula o login e volta ao callback do facade com o `code` da conta demo.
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
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(endpoint)) throw new Error('só local');
const challenge = () =>
  createHash('sha256').update(randomBytes(48).toString('base64url')).digest('base64url');
const cookie = (jar: Map<string, string>) => [...jar].map(([a, b]) => `${a}=${b}`).join('; ');

async function main() {
  const jar = new Map<string, string>();
  const web = new URL(`${endpoint}/oidc/auth`);
  for (const [k, v] of Object.entries({
    response_type: 'code',
    response_mode: 'form_post',
    client_id: env('LOGTO_APP_ID'),
    redirect_uri: `${env('LOGTO_BASE_URL')}/api/logto/callback`,
    state: 'web',
    code_challenge: challenge(),
    code_challenge_method: 'S256',
    scope: 'openid offline_access profile email',
    prompt: 'login consent',
  }))
    web.searchParams.set(k, v);
  await signInWithPassword(createExperienceClient({ endpoint, jar }), {
    authorizeUrl: web.toString(),
    email: process.env.DEMO_EMAIL ?? 'demo@fatia.local',
    password: process.env.DEMO_PASSWORD ?? 'Fatia-demo-2026!',
  });
  console.log('cookies do Logto no "navegador":', [...jar.keys()]);

  const mcp = new URL(`${endpoint}/oidc/auth`);
  for (const [k, v] of Object.entries({
    response_type: 'code',
    client_id: env('LOGTO_MCP_APP_ID'),
    redirect_uri: process.env.PROBE_CALLBACK ?? 'http://localhost:3000/oauth/callback',
    state: 'facade-state',
    code_challenge: challenge(),
    code_challenge_method: 'S256',
    scope: 'openid offline_access',
    prompt: process.env.P2 ?? 'consent',
    resource: env('LOGTO_AUDIENCE'),
    direct_sign_in: 'social:google',
  }))
    mcp.searchParams.set(k, v);

  let url = mcp.toString();
  for (let hop = 0; hop < 10; hop += 1) {
    const res = await fetch(url, { redirect: 'manual', headers: { Cookie: cookie(jar) } });
    for (const sc of res.headers.getSetCookie()) {
      const [kv] = sc.split(';');
      const i = kv.indexOf('=');
      jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    const loc = res.headers.get('location');
    console.log(hop, res.status, (loc ?? '').replace(/code=[^&]+/, 'code=<CODE>'));
    if (!loc) return;
    const next = new URL(loc, url);
    if (next.pathname === '/consent') {
      // O que a tela /consent do Logto faz sozinha para app próprio.
      const c = await fetch(`${endpoint}/api/interaction/consent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie(jar) },
        body: '{}',
      });
      console.log('consent', c.status);
      url = ((await c.json()) as { redirectTo: string }).redirectTo;
      continue;
    }
    if (next.searchParams.has('code')) {
      console.log('=> callback do facade com code da sessão existente, sem tela de login');
      return;
    }
    url = next.toString();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
