import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PASSWORD_POLICY, ExperienceError, type ExperienceClient } from '@fatia/api-client';

/**
 * As rotas do login dentro da web (#541, ADR 051). O Logto é trocado pelos
 * fluxos de `@fatia/api-client` (testados lá contra um Logto de mentira); aqui
 * vale o que é da web: origem, limite por IP, o jar cifrado entre as duas
 * requisições, o `next` e a sessão do `@logto/next` no fim.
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
  jars: [] as Map<string, string>[],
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
    createExperienceClient: (opts: { jar?: Map<string, string> }) => {
      const jar = opts.jar ?? new Map<string, string>();
      flows.jars.push(jar);
      return { jar } as unknown as ExperienceClient;
    },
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
const ctx = (action: string) => ({ params: Promise.resolve({ action }) });

function post(
  action: string,
  body: unknown,
  opts: { origin?: string | null; ip?: string; cookie?: string; contentType?: string } = {},
) {
  const headers = new Headers({ 'content-type': opts.contentType ?? 'application/json' });
  if (opts.origin !== null) headers.set('origin', opts.origin ?? ORIGIN);
  headers.set('x-forwarded-for', `10.0.0.1, ${opts.ip ?? '203.0.113.7'}`);
  if (opts.cookie) headers.set('cookie', opts.cookie);
  return POST(
    new NextRequest(`${ORIGIN}/api/auth/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    ctx(action),
  );
}

/**
 * Achados da revisão adversarial do #547, cada um vermelho no código antes da
 * correção: limite por /64 de IPv6, teto por e-mail de destino e a sessão de
 * quem está logado intacta quando o login ou o pedido de código falham.
 */
describe('revisão do #547', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    flows.jars.length = 0;
    handleSignInClient.mockResolvedValue({
      url: 'http://logto.test/oidc/auth?client_id=web-app&state=st',
    });
    handleSignInCallback.mockResolvedValue(undefined);
    flows.signInWithPassword.mockResolvedValue({ code: 'c0de', state: 'st' });
    flows.requestPasswordResetCode.mockImplementation(
      async (client: { jar: Map<string, string> }, input: { email: string }) => {
        client.jar.set('_interaction', 'reset-1');
        return { email: input.email.toLowerCase(), verificationId: 'ver-2' };
      },
    );
  });

  it('limite de código: um /64 de IPv6 conta como uma pessoa só (6º pedido do mesmo /64 é 429)', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 8; i += 1) {
      const res = await post(
        'reset-code',
        { email: 'vitima@ex.com' },
        { ip: `2001:db8:1:2::${i}` },
      );
      statuses.push(res.status);
    }
    // Antes: oito 200 — cada endereço do mesmo /64 ganhava um balde novo.
    expect(statuses.slice(5)).toEqual([429, 429, 429]);
  });

  it('senha errada não mexe na sessão do @logto/next de quem está logado', async () => {
    // `LogtoClient.handleSignIn` chama `nodeClient.signIn`, que faz
    // `clearAllTokens()` antes de qualquer coisa (@logto/client, `signIn`).
    // Antes: logado + senha errada na /login = deslogado.
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    flows.signInWithPassword.mockRejectedValueOnce(
      new ExperienceError('session.invalid_credentials', 422),
    );
    const res = await post('sign-in', { email: 'a@b.co', password: PASSWORD });
    expect(res.status).toBe(422);
    expect(handleSignInClient).not.toHaveBeenCalled();
  });

  it('teto por e-mail de destino: de IPs diferentes, o 6º código para o mesmo e-mail é 429', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 7; i += 1) {
      const res = await post('reset-code', { email: 'Vitima@Ex.com' }, { ip: `198.51.100.${i}` });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429]);
    expect(flows.requestPasswordResetCode).toHaveBeenCalledTimes(5);
  });

  it('login certo confere a senha fora da sessão da web e só então abre a do @logto/next', async () => {
    const res = await post('sign-in', { email: 'a@b.co', password: PASSWORD });
    expect(res.status).toBe(200);
    const urls = flows.signInWithPassword.mock.calls.map(
      (c) => (c[1] as { authorizeUrl: string }).authorizeUrl,
    );
    expect(urls).toHaveLength(2);
    expect(urls[0]).not.toBe('http://logto.test/oidc/auth?client_id=web-app&state=st');
    expect(urls[1]).toBe('http://logto.test/oidc/auth?client_id=web-app&state=st');
    expect(handleSignInClient).toHaveBeenCalledTimes(1);
    expect(handleSignInCallback).toHaveBeenCalledTimes(1);
  });
});
