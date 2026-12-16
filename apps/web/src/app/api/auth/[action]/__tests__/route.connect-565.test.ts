import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PASSWORD_POLICY, type ExperienceClient } from '@fatia/api-client';

/**
 * O login do conector MCP pela tela do Fatia (#565, ADR 056). Com `connect` (a
 * autorização do app MCP que o facade mandou à `/connect`), as mesmas ações
 * rodam a Experience API contra ESSA autorização e devolvem o callback do
 * facade — sem tocar na sessão da web de quem está logado.
 */

const handleSignInClient = vi.fn();
const handleSignInCallback = vi.fn();

vi.mock('@logto/next/server-actions', () => ({
  default: class {
    handleSignIn = handleSignInClient;
  },
  handleSignIn: (...args: unknown[]) => handleSignInCallback(...args),
}));
vi.mock('@/lib/logto', () => ({
  logtoConfig: {
    baseUrl: 'http://localhost:3030',
    endpoint: 'http://logto.test',
    appId: 'web-app',
    cookieSecret: 'x'.repeat(32),
    resources: ['https://api.fatia.test'],
  },
}));
vi.mock('@/lib/social-targets', () => ({
  loadPasswordPolicy: vi.fn(async () => DEFAULT_PASSWORD_POLICY),
}));

const flows = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  requestSignupCode: vi.fn(),
  completeSignup: vi.fn(),
  requestPasswordResetCode: vi.fn(),
  completePasswordReset: vi.fn(),
}));

vi.mock('@fatia/api-client', async (importOriginal) => {
  const real = await importOriginal<typeof import('@fatia/api-client')>();
  return {
    ...real,
    createExperienceClient: (opts: { jar?: Map<string, string> }) =>
      ({ jar: opts.jar ?? new Map<string, string>() }) as unknown as ExperienceClient,
    signInWithPassword: flows.signInWithPassword,
    requestSignupCode: flows.requestSignupCode,
    completeSignup: flows.completeSignup,
    requestPasswordResetCode: flows.requestPasswordResetCode,
    completePasswordReset: flows.completePasswordReset,
  };
});

import { resetRateLimitsForTests } from '@/lib/auth-guard';
import { POST } from '../route';

const ORIGIN = 'http://localhost:3030';
const PASSWORD = 'Corr3ta-Cavalo-Bateria';
const STATE = 'f'.repeat(48);
const CALLBACK = 'http://localhost:3000/oauth/callback';

function connectUrl(overrides: Record<string, string> = {}): string {
  const url = new URL('http://logto.test/oidc/auth');
  const params = {
    response_type: 'code',
    client_id: 'mcp-app',
    redirect_uri: CALLBACK,
    state: STATE,
    code_challenge: 'c'.repeat(43),
    code_challenge_method: 'S256',
    scope: 'openid offline_access',
    resource: 'https://api.fatia.test',
    prompt: 'consent',
    ...overrides,
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

function post(action: string, body: unknown, cookie?: string) {
  const headers = new Headers({ 'content-type': 'application/json', origin: ORIGIN });
  headers.set('x-forwarded-for', '10.0.0.1, 203.0.113.9');
  if (cookie) headers.set('cookie', cookie);
  return POST(
    new NextRequest(`${ORIGIN}/api/auth/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ action }) },
  );
}

const flowCookie = (res: Response) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith('fatia_auth_flow='))
    ?.split(';')[0];

/** A autorização com que a Experience API rodou no último login com senha. */
const lastAuthorizeUrl = () => {
  const calls = flows.signInWithPassword.mock.calls;
  return new URL((calls[calls.length - 1]![1] as { authorizeUrl: string }).authorizeUrl);
};

describe('/api/auth/[action] com connect (#565)', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    vi.clearAllMocks();
    vi.stubEnv('LOGTO_MCP_APP_ID', 'mcp-app');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3000');
    flows.signInWithPassword.mockResolvedValue({ code: 'c0de', state: STATE });
    flows.completeSignup.mockResolvedValue(undefined);
    flows.completePasswordReset.mockResolvedValue(undefined);
    flows.requestSignupCode.mockImplementation(
      async (client: { jar: Map<string, string> }, input: { email: string }) => {
        client.jar.set('_interaction', 'signup-1');
        return { email: input.email.toLowerCase(), verificationId: 'ver-1' };
      },
    );
    flows.requestPasswordResetCode.mockImplementation(
      async (client: { jar: Map<string, string> }, input: { email: string }) => {
        client.jar.set('_interaction', 'reset-1');
        return { email: input.email.toLowerCase(), verificationId: 'ver-2' };
      },
    );
  });

  afterEach(() => vi.unstubAllEnvs());

  it('entrar: roda a Experience API na autorização do conector e volta ao callback do facade', async () => {
    const res = await post('sign-in', {
      email: 'demo@fatia.local',
      password: PASSWORD,
      connect: connectUrl(),
    });

    expect(res.status).toBe(200);
    const redirectTo = new URL(((await res.json()) as { redirectTo: string }).redirectTo);
    expect(redirectTo.origin + redirectTo.pathname).toBe(CALLBACK);
    expect(redirectTo.searchParams.get('code')).toBe('c0de');
    expect(redirectTo.searchParams.get('state')).toBe(STATE);

    const used = lastAuthorizeUrl();
    expect(used.searchParams.get('client_id')).toBe('mcp-app');
    expect(used.searchParams.get('state')).toBe(STATE);
    expect(used.searchParams.get('response_mode')).toBe('form_post');
    // Uma ida só ao Logto, e a sessão da web de quem está logado fica como está.
    expect(flows.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(handleSignInClient).not.toHaveBeenCalled();
    expect(handleSignInCallback).not.toHaveBeenCalled();
  });

  it('connect que não é a autorização do app MCP com o callback do facade: 400, sem falar com o Logto', async () => {
    for (const connect of [
      connectUrl({ redirect_uri: 'https://evil.test/cb' }),
      connectUrl({ client_id: 'web-app' }),
      connectUrl().replace('logto.test', 'evil.test'),
      'https://evil.test/',
      42,
    ]) {
      const res = await post('sign-in', { email: 'a@b.co', password: PASSWORD, connect });
      expect(res.status).toBe(400);
    }
    expect(flows.signInWithPassword).not.toHaveBeenCalled();
  });

  it('sem LOGTO_MCP_APP_ID na web, o conector não entra por aqui', async () => {
    vi.stubEnv('LOGTO_MCP_APP_ID', '');
    const res = await post('sign-in', {
      email: 'a@b.co',
      password: PASSWORD,
      connect: connectUrl(),
    });
    expect(res.status).toBe(400);
    expect(flows.signInWithPassword).not.toHaveBeenCalled();
  });

  it('um state diferente do da autorização não leva o code a lugar nenhum', async () => {
    flows.signInWithPassword.mockResolvedValue({ code: 'c0de', state: 'outro' });
    const res = await post('sign-in', {
      email: 'a@b.co',
      password: PASSWORD,
      connect: connectUrl(),
    });
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('c0de');
  });

  it('criar conta: conclui o cadastro e entra no conector, não na web', async () => {
    const first = await post('sign-up-code', { email: 'nova@fatia.local' });
    const res = await post(
      'sign-up',
      { code: '123456', password: PASSWORD, name: 'Nova', connect: connectUrl() },
      flowCookie(first),
    );

    expect(res.status).toBe(200);
    const redirectTo = new URL(((await res.json()) as { redirectTo: string }).redirectTo);
    expect(redirectTo.origin + redirectTo.pathname).toBe(CALLBACK);
    expect(flows.completeSignup).toHaveBeenCalledTimes(1);
    expect(lastAuthorizeUrl().searchParams.get('client_id')).toBe('mcp-app');
    expect(handleSignInCallback).not.toHaveBeenCalled();
  });

  it('esqueci a senha: troca a senha e entra no conector com a senha nova', async () => {
    const first = await post('reset-code', { email: 'demo@fatia.local' });
    const res = await post(
      'reset',
      { code: '123456', password: PASSWORD, connect: connectUrl() },
      flowCookie(first),
    );

    expect(res.status).toBe(200);
    const redirectTo = new URL(((await res.json()) as { redirectTo: string }).redirectTo);
    expect(redirectTo.searchParams.get('state')).toBe(STATE);
    expect(flows.completePasswordReset).toHaveBeenCalledTimes(1);
    expect(lastAuthorizeUrl().searchParams.get('client_id')).toBe('mcp-app');
    expect(handleSignInCallback).not.toHaveBeenCalled();
  });

  it('o login do conector conta no mesmo limite por IP do login da web', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) {
      const res = await post('sign-in', {
        email: 'a@b.co',
        password: PASSWORD,
        connect: connectUrl(),
      });
      statuses.push(res.status);
    }
    expect(statuses[19]).toBe(200);
    expect(statuses[20]).toBe(429);
  });
});
