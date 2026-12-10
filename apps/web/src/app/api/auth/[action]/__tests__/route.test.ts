import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const flowCookie = (res: Response) => {
  const raw = res.headers.getSetCookie().find((c) => c.startsWith('fatia_auth_flow='));
  return raw ? raw.split(';')[0]! : undefined;
};

describe('/api/auth/[action]', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    flows.jars.length = 0;
    vi.stubEnv('LOGTO_ENDPOINT', 'http://logto.test');
    handleSignInClient.mockResolvedValue({
      url: 'http://logto.test/oidc/auth?client_id=web-app&state=st',
    });
    handleSignInCallback.mockResolvedValue(undefined);
    flows.signInWithPassword.mockResolvedValue({ code: 'c0de', state: 'st' });
    flows.completeSignup.mockResolvedValue({ code: 'c0de', state: 'st' });
    flows.completePasswordReset.mockResolvedValue(undefined);
    flows.requestSignupCode.mockImplementation(
      async (client: { jar: Map<string, string> }, input: { email: string }) => {
        client.jar.set('_interaction', '{"web-app":"u1","_legacy":"u1"}');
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

  describe('CSRF e entrada', () => {
    it('recusa POST de outra origem, sem falar com o Logto', async () => {
      const res = await post(
        'sign-in',
        { email: 'a@b.co', password: PASSWORD },
        { origin: 'https://evil.example' },
      );
      expect(res.status).toBe(403);
      expect(handleSignInClient).not.toHaveBeenCalled();
      expect(flows.signInWithPassword).not.toHaveBeenCalled();
    });

    it('recusa POST sem Origin', async () => {
      const res = await post('sign-in', { email: 'a@b.co', password: PASSWORD }, { origin: null });
      expect(res.status).toBe(403);
    });

    it('recusa corpo que não é JSON (um <form> de outro site não chega aqui)', async () => {
      const res = await post(
        'sign-in',
        { email: 'a@b.co', password: PASSWORD },
        { contentType: 'application/x-www-form-urlencoded' },
      );
      expect(res.status).toBe(415);
    });

    it('ação desconhecida é 404', async () => {
      const res = await post('nada', {});
      expect(res.status).toBe(404);
    });

    it('e-mail inválido ou senha vazia: 400 em português', async () => {
      const res = await post('sign-in', { email: 'sem-arroba', password: '' });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Confira os dados digitados.');
      expect(flows.signInWithPassword).not.toHaveBeenCalled();
    });
  });

  describe('entrar', () => {
    it('abre a autorização pelo @logto/next com form_post, entra e fecha a sessão no callback', async () => {
      const res = await post('sign-in', {
        email: 'Ana@Ex.com ',
        password: PASSWORD,
        next: '/c/tok',
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ redirectTo: '/c/tok' });

      const [options] = handleSignInClient.mock.calls[0]!;
      expect(options).toMatchObject({
        redirectUri: 'http://localhost:3030/api/logto/callback',
        prompt: ['login', 'consent'],
        extraParams: { response_mode: 'form_post' },
      });
      expect(flows.signInWithPassword).toHaveBeenCalledWith(expect.anything(), {
        authorizeUrl: 'http://logto.test/oidc/auth?client_id=web-app&state=st',
        email: 'Ana@Ex.com',
        password: PASSWORD,
      });
      const [, callbackUri] = handleSignInCallback.mock.calls[0]!;
      expect(String(callbackUri)).toBe(
        'http://localhost:3030/api/logto/callback?code=c0de&state=st',
      );
    });

    it('sem next, ou com next de fora, vai ao Início', async () => {
      const sem = await post('sign-in', { email: 'a@b.co', password: PASSWORD });
      expect((await sem.json()).redirectTo).toBe('/');
      const fora = await post('sign-in', {
        email: 'a@b.co',
        password: PASSWORD,
        next: '//evil.example',
      });
      expect((await fora.json()).redirectTo).toBe('/');
    });

    it('senha errada: 401 com a frase do app, sem a senha em log nem na resposta', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      flows.signInWithPassword.mockRejectedValueOnce(
        new ExperienceError('session.invalid_credentials', 422),
      );
      const res = await post('sign-in', { email: 'a@b.co', password: PASSWORD });
      expect(res.status).toBe(422);
      const text = await res.text();
      expect(JSON.parse(text).error).toBe('E-mail ou senha incorretos.');
      expect(text).not.toContain(PASSWORD);
      const logged = JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
      expect(logged).not.toContain(PASSWORD);
      expect(handleSignInCallback).not.toHaveBeenCalled();
    });

    it('falha inesperada vira 502 com frase genérica', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      flows.signInWithPassword.mockRejectedValueOnce(new Error(`boom ${PASSWORD}`));
      const res = await post('sign-in', { email: 'a@b.co', password: PASSWORD });
      expect(res.status).toBe(502);
      const text = await res.text();
      expect(JSON.parse(text).error).toBe('Não foi possível concluir agora. Tente de novo.');
      expect(text).not.toContain(PASSWORD);
    });
  });

  describe('criar conta', () => {
    it('pede o código, guarda o jar cifrado num cookie curto e não devolve nada do Logto', async () => {
      const res = await post('sign-up-code', { email: 'Ana@Ex.com' });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      // Autorização descartável (revisão do #547): pedir o código não passa
      // pelo `@logto/next`, que apagaria os tokens de quem está logado.
      expect(flows.requestSignupCode).toHaveBeenCalledWith(expect.anything(), {
        authorizeUrl: expect.stringMatching(/^http:\/\/logto\.test\/oidc\/auth\?client_id=web-app&/),
        email: 'Ana@Ex.com',
      });
      expect(handleSignInClient).not.toHaveBeenCalled();

      const raw = res.headers.getSetCookie().find((c) => c.startsWith('fatia_auth_flow='))!;
      expect(raw).toMatch(/HttpOnly/i);
      expect(raw).toMatch(/SameSite=strict/i);
      expect(raw).toMatch(/Path=\/api\/auth/);
      expect(raw).toMatch(/Max-Age=900/);
      // Cifrado: nem o e-mail nem o cookie do Logto aparecem.
      expect(raw).not.toContain('ana@ex.com');
      expect(raw).not.toContain('_interaction');
      expect(raw).not.toContain('ver-1');
    });

    it('conclui com o jar de volta, grava o nome para o onboarding, apaga o jar e entra', async () => {
      const first = await post('sign-up-code', { email: 'ana@ex.com' });
      const cookie = flowCookie(first)!;

      const res = await post(
        'sign-up',
        { code: '123456', password: PASSWORD, name: '  Ana   Souza ', next: '/c/tok' },
        { cookie },
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ redirectTo: '/c/tok' });

      const [client, input] = flows.completeSignup.mock.calls[0]!;
      expect([...(client as { jar: Map<string, string> }).jar]).toEqual([
        ['_interaction', '{"web-app":"u1","_legacy":"u1"}'],
      ]);
      expect(input).toEqual({
        email: 'ana@ex.com',
        verificationId: 'ver-1',
        code: '123456',
        password: PASSWORD,
        name: 'Ana Souza',
      });
      expect(String(handleSignInCallback.mock.calls[0]![1])).toBe(
        'http://localhost:3030/api/logto/callback?code=c0de&state=st',
      );
      // O cadastro não abre outra autorização: a do primeiro passo é a que vale.
      expect(handleSignInClient).toHaveBeenCalledTimes(1);

      const setCookies = res.headers.getSetCookie();
      expect(setCookies.find((c) => c.startsWith('fatia_auth_flow='))).toMatch(
        /Expires=Thu, 01 Jan 1970 00:00:00 GMT/,
      );
      expect(setCookies.find((c) => c.startsWith('fatia_signup_name='))).toContain('Ana%20Souza');
    });

    it('sem o cookie do primeiro passo: "comece de novo", sem falar com o Logto', async () => {
      const res = await post('sign-up', { code: '123456', password: PASSWORD, name: 'Ana' });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('O tempo para concluir acabou. Comece de novo.');
      expect(flows.completeSignup).not.toHaveBeenCalled();
    });

    it('cookie adulterado vale como ausente', async () => {
      const cookie = flowCookie(await post('sign-up-code', { email: 'ana@ex.com' }))!;
      const [name, value] = cookie.split('=');
      const flipped = value!.slice(0, -2) + (value!.endsWith('A') ? 'BB' : 'AA');
      const res = await post(
        'sign-up',
        { code: '123456', password: PASSWORD, name: 'Ana' },
        { cookie: `${name}=${flipped}` },
      );
      expect(res.status).toBe(400);
      expect(flows.completeSignup).not.toHaveBeenCalled();
    });

    it('o jar vence em 15 minutos', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        const cookie = flowCookie(await post('sign-up-code', { email: 'ana@ex.com' }))!;
        vi.setSystemTime(Date.now() + 16 * 60 * 1000);
        const res = await post(
          'sign-up',
          { code: '123456', password: PASSWORD, name: 'Ana' },
          { cookie },
        );
        expect(res.status).toBe(400);
        expect(flows.completeSignup).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('o jar do "esqueci a senha" não serve para concluir um cadastro', async () => {
      const cookie = flowCookie(await post('reset-code', { email: 'ana@ex.com' }))!;
      const res = await post(
        'sign-up',
        { code: '123456', password: PASSWORD, name: 'Ana' },
        { cookie },
      );
      expect(res.status).toBe(400);
      expect(flows.completeSignup).not.toHaveBeenCalled();
    });

    it('código errado: a frase do app, e o jar continua para tentar de novo', async () => {
      const cookie = flowCookie(await post('sign-up-code', { email: 'ana@ex.com' }))!;
      flows.completeSignup.mockRejectedValueOnce(
        new ExperienceError('verification_code.code_mismatch', 400),
      );
      const res = await post(
        'sign-up',
        { code: '000000', password: PASSWORD, name: 'Ana' },
        { cookie },
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Código incorreto. Confira o e-mail e tente de novo.');
      const raw = res.headers.getSetCookie().find((c) => c.startsWith('fatia_auth_flow='));
      expect(raw === undefined || !/Max-Age=0/i.test(raw)).toBe(true);
    });

    it('senha fraca recusada pelo Logto: a regra em português', async () => {
      const cookie = flowCookie(await post('sign-up-code', { email: 'ana@ex.com' }))!;
      flows.completeSignup.mockRejectedValueOnce(
        new ExperienceError('password.rejected', 422, [{ code: 'password_rejected.pwned' }]),
      );
      const res = await post(
        'sign-up',
        { code: '123456', password: PASSWORD, name: 'Ana' },
        { cookie },
      );
      expect((await res.json()).error).toBe(
        'Esta senha já apareceu em vazamentos de outros sites. Escolha outra.',
      );
    });

    it('e-mail já usado: a frase do app', async () => {
      flows.requestSignupCode.mockRejectedValueOnce(
        new ExperienceError('user.email_already_in_use', 422),
      );
      const res = await post('sign-up-code', { email: 'ana@ex.com' });
      expect((await res.json()).error).toBe('Este e-mail já tem conta. Entre com a sua senha.');
      expect(flowCookie(res)).toBeUndefined();
    });
  });

  describe('esqueci a senha', () => {
    it('não toca na sessão do @logto/next ao pedir o código (quem está logado continua)', async () => {
      const res = await post('reset-code', { email: 'ana@ex.com' });
      expect(res.status).toBe(200);
      expect(handleSignInClient).not.toHaveBeenCalled();
      const [, input] = flows.requestPasswordResetCode.mock.calls[0]!;
      const authorize = new URL((input as { authorizeUrl: string }).authorizeUrl);
      expect(`${authorize.origin}${authorize.pathname}`).toBe('http://logto.test/oidc/auth');
      expect(authorize.searchParams.get('client_id')).toBe('web-app');
      expect(authorize.searchParams.get('redirect_uri')).toBe(
        'http://localhost:3030/api/logto/callback',
      );
      expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');
    });

    it('troca a senha com o jar de volta e já entra com a senha nova', async () => {
      const cookie = flowCookie(await post('reset-code', { email: 'ana@ex.com' }))!;
      const res = await post(
        'reset',
        { code: '123456', password: PASSWORD, next: '/you' },
        { cookie },
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ redirectTo: '/you' });

      const [client, input] = flows.completePasswordReset.mock.calls[0]!;
      expect([...(client as { jar: Map<string, string> }).jar]).toEqual([
        ['_interaction', 'reset-1'],
      ]);
      expect(input).toEqual({
        email: 'ana@ex.com',
        verificationId: 'ver-2',
        code: '123456',
        password: PASSWORD,
      });
      expect(flows.signInWithPassword).toHaveBeenCalledWith(expect.anything(), {
        authorizeUrl: 'http://logto.test/oidc/auth?client_id=web-app&state=st',
        email: 'ana@ex.com',
        password: PASSWORD,
      });
      expect(handleSignInCallback).toHaveBeenCalledTimes(1);
      expect(res.headers.getSetCookie().find((c) => c.startsWith('fatia_auth_flow='))).toMatch(
        /Expires=Thu, 01 Jan 1970 00:00:00 GMT/,
      );
    });

    it('o jar do cadastro não serve para trocar senha', async () => {
      const cookie = flowCookie(await post('sign-up-code', { email: 'ana@ex.com' }))!;
      const res = await post('reset', { code: '123456', password: PASSWORD }, { cookie });
      expect(res.status).toBe(400);
      expect(flows.completePasswordReset).not.toHaveBeenCalled();
    });
  });

  describe('limite por IP', () => {
    it('o envio de código para depois de 5 pedidos do mesmo IP em 10 minutos', async () => {
      for (let i = 0; i < 5; i += 1) {
        expect((await post('sign-up-code', { email: `a${i}@ex.com` })).status).toBe(200);
      }
      const blocked = await post('reset-code', { email: 'z@ex.com' });
      expect(blocked.status).toBe(429);
      expect((await blocked.json()).error).toBe(
        'Muitas tentativas. Espere alguns minutos e tente de novo.',
      );
      // Outro IP não paga pelo primeiro.
      expect(
        (await post('sign-up-code', { email: 'b@ex.com' }, { ip: '198.51.100.9' })).status,
      ).toBe(200);
    });

    it('o login para depois de 20 tentativas do mesmo IP em 10 minutos', async () => {
      for (let i = 0; i < 20; i += 1) {
        expect((await post('sign-in', { email: 'a@b.co', password: PASSWORD })).status).toBe(200);
      }
      expect((await post('sign-in', { email: 'a@b.co', password: PASSWORD })).status).toBe(429);
    });
  });
});
