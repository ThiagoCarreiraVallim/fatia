import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import LogtoClient, { handleSignIn } from '@logto/next/server-actions';
import { Prompt } from '@logto/next';
import {
  ExperienceError,
  buildNativeAuthorizeUrl,
  cleanName,
  completePasswordReset,
  completeSignup,
  createExperienceClient,
  experienceErrorMessage,
  requestPasswordResetCode,
  requestSignupCode,
  signInWithPassword,
  type PasswordPolicy,
  type PendingCode,
} from '@fatia/api-client';
import {
  FLOW_COOKIE,
  FLOW_COOKIE_PATH,
  FLOW_MAX_AGE_S,
  openFlow,
  sealFlow,
  type FlowKind,
  type PendingFlow,
} from '@/lib/auth-flow-cookie';
import { allowRequest, requestIp, sameOriginJson } from '@/lib/auth-guard';
import {
  connectorCallbackUrl,
  connectorConfig,
  formPostAuthorizeUrl,
  parseConnectorAuthorizeUrl,
  type ConnectorAuthorize,
} from '@/lib/connector-authorize';
import { logtoConfig } from '@/lib/logto';
import { safeNextPath } from '@/lib/next-path';
import { SIGNUP_NAME_COOKIE, SIGNUP_NAME_MAX_AGE_S } from '@/lib/onboarding-cookies';
import { loadPasswordPolicy } from '@/lib/social-targets';

/**
 * Login, cadastro e "esqueci a senha" na tela da web, igual ao app (#541, ADR
 * 051). O navegador não fala com a Experience API do Logto (o cookie da
 * interação é do domínio do Logto); quem fala é este servidor, com os mesmos
 * fluxos de `@fatia/api-client` que o app usa.
 *
 * A autorização começa pelo `@logto/next` (o `state` e o code verifier ficam na
 * sessão dele, como no login de antes) com `response_mode=form_post`; o `code`
 * que a Experience API devolve volta pelo callback do próprio `@logto/next`. A
 * sessão da web fica igual à do login pela tela do Logto.
 *
 * A senha chega no corpo do POST e vai direto ao Logto: nunca é registrada,
 * guardada nem devolvida.
 *
 * Com `connect` no corpo (#565, ADR 056), as mesmas ações entram no conector
 * MCP em vez da web: o fim do fluxo roda a Experience API contra a autorização
 * do app MCP que o facade da API mandou à `/connect`, e devolve o callback do
 * facade em `redirectTo`. A sessão da web não é tocada.
 */

type Action = 'sign-in' | 'sign-up-code' | 'sign-up' | 'reset-code' | 'reset';
const ACTIONS: readonly Action[] = ['sign-in', 'sign-up-code', 'sign-up', 'reset-code', 'reset'];

const WINDOW_MS = 10 * 60 * 1000;
/** Mandar código gasta e-mail: teto mais baixo, e cadastro e senha dividem o balde. */
const LIMITS: Record<Action, { bucket: string; limit: number }> = {
  'sign-in': { bucket: 'sign-in', limit: 20 },
  'sign-up-code': { bucket: 'code', limit: 5 },
  'reset-code': { bucket: 'code', limit: 5 },
  'sign-up': { bucket: 'complete', limit: 20 },
  reset: { bucket: 'complete', limit: 20 },
};

/** Códigos mandados para um mesmo e-mail por janela, venha de onde vier. */
const CODES_PER_EMAIL = 5;

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const CODE = /^\d{4,8}$/;
const CALLBACK_PATH = '/api/logto/callback';

type Body = Record<string, unknown>;
type RouteContext = { params: Promise<{ action: string }> };

class BadInput extends Error {}

const secure = () => logtoConfig.baseUrl.startsWith('https://');
const callbackUri = () => new URL(CALLBACK_PATH, logtoConfig.baseUrl).toString();
const newClient = (jar?: Map<string, string>) =>
  createExperienceClient({ endpoint: logtoConfig.endpoint, jar });

function text(body: Body, key: string, max: number): string {
  const value = body[key];
  if (typeof value !== 'string' || value.length === 0 || value.length > max) throw new BadInput();
  return value;
}

function emailOf(body: Body): string {
  const email = text(body, 'email', 320).trim();
  if (!EMAIL.test(email)) throw new BadInput();
  return email;
}

function codeOf(body: Body): string {
  const code = text(body, 'code', 16).trim();
  if (!CODE.test(code)) throw new BadInput();
  return code;
}

const passwordOf = (body: Body) => text(body, 'password', 256);

/** A autorização da web pelo `@logto/next`: grava `state` e verifier na sessão dele. */
async function webAuthorizeUrl(): Promise<string> {
  const client = new LogtoClient(logtoConfig);
  const { url } = await client.handleSignIn({
    redirectUri: callbackUri(),
    // `login` ignora a sessão que o Logto ainda tenha; `consent` libera o refresh token.
    prompt: [Prompt.Login, Prompt.Consent],
    // O Logto responde com o HTML do form_post (`code` e `state`), que o
    // servidor lê, em vez de redirecionar o fetch para o próprio callback.
    extraParams: { response_mode: 'form_post' },
  });
  return url;
}

/**
 * Uma autorização só para abrir a interação do "esqueci a senha", que não
 * devolve `code`. Não passa pelo `@logto/next`, para não mexer na sessão de
 * quem está logado e veio trocar a senha.
 */
function throwawayAuthorizeUrl(): string {
  const verifier = randomBytes(32).toString('base64url');
  const url = new URL(
    buildNativeAuthorizeUrl({
      authorizationEndpoint: `${logtoConfig.endpoint.replace(/\/+$/, '')}/oidc/auth`,
      clientId: logtoConfig.appId,
      redirectUri: callbackUri(),
      codeChallenge: createHash('sha256').update(verifier).digest('base64url'),
      state: randomBytes(16).toString('base64url'),
      resource: logtoConfig.resources?.[0] ?? '',
    }),
  );
  if (!url.searchParams.get('resource')) url.searchParams.delete('resource');
  return url.toString();
}

/** Entra na web com uma senha já conferida: autorização e sessão do `@logto/next`. */
async function signInToWeb(email: string, password: string): Promise<void> {
  const result = await signInWithPassword(newClient(), {
    authorizeUrl: await webAuthorizeUrl(),
    email,
    password,
  });
  await finishWebSignIn(result);
}

/**
 * A autorização do conector que veio no corpo, ou `null` sem `connect`. Um
 * `connect` que não é a autorização do app MCP com o callback do facade é
 * entrada inválida: nada vai ao Logto.
 */
function connectOf(body: Body): ConnectorAuthorize | null {
  if (body.connect === undefined) return null;
  const parsed = parseConnectorAuthorizeUrl(body.connect, connectorConfig());
  if (!parsed) throw new BadInput();
  return parsed;
}

/**
 * Entra no conector com a senha: a Experience API na autorização do facade, e
 * o navegador volta ao callback dele. Uma ida só ao Logto e nenhuma à sessão
 * da web, que fica como estava (logada ou não).
 */
async function signInToConnector(
  connect: ConnectorAuthorize,
  email: string,
  password: string,
): Promise<NextResponse> {
  const result = await signInWithPassword(newClient(), {
    authorizeUrl: formPostAuthorizeUrl(connect),
    email,
    password,
  });
  return NextResponse.json({ redirectTo: connectorCallbackUrl(connect, result) });
}

/** Fecha a sessão da web com o `code`, pelo mesmo caminho do callback do Logto. */
async function finishWebSignIn(result: { code: string; state: string }): Promise<void> {
  const url = new URL(callbackUri());
  url.searchParams.set('code', result.code);
  url.searchParams.set('state', result.state);
  await handleSignIn(logtoConfig, url);
}

function setFlowCookie(res: NextResponse, flow: PendingFlow) {
  res.cookies.set(FLOW_COOKIE, sealFlow(flow, logtoConfig.cookieSecret), {
    httpOnly: true,
    sameSite: 'strict',
    secure: secure(),
    path: FLOW_COOKIE_PATH,
    maxAge: Math.max(1, Math.round((flow.exp - Date.now()) / 1000)),
  });
}

function clearFlowCookie(res: NextResponse) {
  // `Expires` no passado, não `maxAge: 0`: ao juntar com os cookies que o
  // `@logto/next` grava por `cookies()`, o Next reescreve o cabeçalho e perde o
  // `Max-Age=0` — o navegador ficava com o jar vazio como cookie de sessão.
  res.cookies.set(FLOW_COOKIE, '', {
    httpOnly: true,
    sameSite: 'strict',
    secure: secure(),
    path: FLOW_COOKIE_PATH,
    expires: new Date(0),
  });
}

function errorResponse(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

/** Começa um fluxo com código: abre a interação, manda o e-mail e guarda o jar. */
async function startCodeFlow(
  kind: FlowKind,
  email: string,
  authorizeUrl: string,
): Promise<NextResponse> {
  const jar = new Map<string, string>();
  const client = newClient(jar);
  const request = kind === 'Register' ? requestSignupCode : requestPasswordResetCode;
  const pending: PendingCode = await request(client, { authorizeUrl, email });
  const res = NextResponse.json({ ok: true });
  setFlowCookie(res, {
    kind,
    email: pending.email,
    verificationId: pending.verificationId,
    jar: [...jar],
    exp: Date.now() + FLOW_MAX_AGE_S * 1000,
  });
  return res;
}

/**
 * Conclui um fluxo com código, com o jar de volta. Se falhar (código errado,
 * senha recusada), o jar — que o Logto pode ter mudado — volta ao cookie, e a
 * pessoa tenta de novo sem pedir outro código.
 */
async function finishCodeFlow(
  req: NextRequest,
  kind: FlowKind,
  run: (flow: PendingFlow, jar: Map<string, string>) => Promise<NextResponse>,
): Promise<NextResponse> {
  const flow = openFlow(req.cookies.get(FLOW_COOKIE)?.value, logtoConfig.cookieSecret, kind);
  if (!flow) throw new ExperienceError('session.not_found', 400);
  const jar = new Map(flow.jar);
  try {
    const res = await run(flow, jar);
    clearFlowCookie(res);
    return res;
  } catch (err) {
    throw Object.assign(err instanceof Error ? err : new Error('unknown'), {
      retryFlow: { ...flow, jar: [...jar] },
    });
  }
}

async function handle(action: Action, req: NextRequest, body: Body): Promise<NextResponse> {
  const next = safeNextPath(typeof body.next === 'string' ? body.next : null) ?? '/';
  const connect = connectOf(body);

  switch (action) {
    case 'sign-in': {
      const email = emailOf(body);
      const password = passwordOf(body);
      if (connect) return signInToConnector(connect, email, password);
      // A senha é conferida numa autorização descartável antes de abrir a do
      // `@logto/next`: o `handleSignIn` dele apaga os tokens da sessão atual
      // logo de cara, e quem está logado e erra a senha ficava deslogado
      // (revisão do #547). O `code` descartável não é trocado e vence sozinho.
      await signInWithPassword(newClient(), {
        authorizeUrl: throwawayAuthorizeUrl(),
        email,
        password,
      });
      await signInToWeb(email, password);
      return NextResponse.json({ redirectTo: next });
    }
    case 'sign-up-code':
    case 'reset-code': {
      const email = emailOf(body);
      // O teto por IP não segura quem troca de endereço; o por destino barra o
      // bombardeio de códigos no e-mail de alguém (revisão do #547).
      if (!allowRequest(`code-to:${email.toLowerCase()}`, CODES_PER_EMAIL, WINDOW_MS)) {
        throw new ExperienceError('too_many', 429);
      }
      // Autorização descartável nos dois: pedir o código não mexe na sessão de
      // quem está logado. A sessão da web só abre no fim, com a senha.
      return startCodeFlow(
        action === 'sign-up-code' ? 'Register' : 'ForgotPassword',
        email,
        throwawayAuthorizeUrl(),
      );
    }
    case 'sign-up': {
      const code = codeOf(body);
      const password = passwordOf(body);
      const name = cleanName(text(body, 'name', 200));
      if (!name) throw new BadInput();
      return finishCodeFlow(req, 'Register', async (flow, jar) => {
        // A conta nasce na autorização descartável do pedido do código; a
        // sessão da web abre em seguida, com a senha que acabou de ser criada.
        await completeSignup(newClient(jar), {
          email: flow.email,
          verificationId: flow.verificationId,
          code,
          password,
          name,
        });
        let res: NextResponse;
        if (connect) {
          res = await signInToConnector(connect, flow.email, password);
        } else {
          await signInToWeb(flow.email, password);
          res = NextResponse.json({ redirectTo: next });
        }
        // O onboarding grava o nome no perfil da Fatia e apaga o cookie (#371);
        // quem criou a conta pelo conector o encontra na primeira vez na web.
        res.cookies.set(SIGNUP_NAME_COOKIE, name, {
          httpOnly: false,
          sameSite: 'lax',
          secure: secure(),
          path: '/',
          maxAge: SIGNUP_NAME_MAX_AGE_S,
        });
        return res;
      });
    }
    case 'reset': {
      const code = codeOf(body);
      const password = passwordOf(body);
      return finishCodeFlow(req, 'ForgotPassword', async (flow, jar) => {
        await completePasswordReset(newClient(jar), {
          email: flow.email,
          verificationId: flow.verificationId,
          code,
          password,
        });
        // Como no app: depois da troca, já entra com a senha nova.
        if (connect) return signInToConnector(connect, flow.email, password);
        await signInToWeb(flow.email, password);
        return NextResponse.json({ redirectTo: next });
      });
    }
  }
}

export async function POST(req: NextRequest, ctx: RouteContext): Promise<NextResponse> {
  const { action: raw } = await ctx.params;
  const action = ACTIONS.find((a) => a === raw);
  if (!action) return errorResponse(404, 'Não encontrado.');

  const check = sameOriginJson(req, logtoConfig.baseUrl);
  if (check === 'origin') return errorResponse(403, 'Origem não permitida.');
  if (check === 'type') return errorResponse(415, 'Confira os dados digitados.');

  const { bucket, limit } = LIMITS[action];
  if (!allowRequest(`${bucket}:${requestIp(req)}`, limit, WINDOW_MS)) {
    return errorResponse(429, experienceErrorMessage(new ExperienceError('too_many', 429)));
  }

  let body: Body;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new BadInput();
    body = parsed as Body;
  } catch {
    return errorResponse(400, 'Confira os dados digitados.');
  }

  try {
    return await handle(action, req, body);
  } catch (err) {
    if (err instanceof BadInput) return errorResponse(400, 'Confira os dados digitados.');
    const policy: PasswordPolicy = await loadPasswordPolicy();
    const retryFlow = (err as { retryFlow?: PendingFlow }).retryFlow;
    let res: NextResponse;
    if (err instanceof ExperienceError) {
      // Só o código do Logto vai ao log: nunca o corpo, que tem a senha.
      console.warn(`[auth] ${action}: ${err.code} (${err.status})`);
      const status = err.status >= 400 && err.status < 500 ? err.status : 502;
      res = errorResponse(status, experienceErrorMessage(err, policy));
    } else {
      // Do lado do servidor, um TypeError é o Logto fora do alcance da web, não a
      // internet de quem digita: frase genérica, e só o nome do erro no log.
      console.error(`[auth] ${action} falhou: ${err instanceof Error ? err.name : typeof err}`);
      res = errorResponse(502, 'Não foi possível concluir agora. Tente de novo.');
    }
    if (retryFlow) setFlowCookie(res, retryFlow);
    return res;
  }
}
