import { createHash } from 'node:crypto';
import { OAuthFacadeService } from '../oauth-facade.service';
import { OAuthError } from '../oauth-error';
import type { PrismaService } from '../../common/prisma.service';
import type { ConfigService } from '@nestjs/config';
import type { McpConnectionRecorder } from '../mcp-connection.service';

type MockPrisma = {
  mcpOAuthClient: {
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
    deleteMany: jest.Mock;
  };
  mcpOAuthAuthorization: {
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
  };
};

const makePrisma = (): MockPrisma => ({
  mcpOAuthClient: {
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    // `registerClient` poda clientes DCR abandonados (#170, ADR 011).
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
  mcpOAuthAuthorization: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
});

const CONFIG: Record<string, string | undefined> = {
  LOGTO_ENDPOINT: 'https://logto.example.com',
  LOGTO_AUDIENCE: 'https://api.example.com',
  LOGTO_MCP_APP_ID: 'app-id',
  LOGTO_MCP_APP_SECRET: 'app-secret',
};

const makeConfig = (overrides: Record<string, string | undefined> = {}): ConfigService => {
  const values = { ...CONFIG, ...overrides };
  return {
    get: jest.fn((key: string) => values[key]),
    getOrThrow: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
};

const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

describe('OAuthFacadeService', () => {
  let prisma: MockPrisma;
  let service: OAuthFacadeService;
  const fetchMock = jest.fn();
  const connections = { recordExchange: jest.fn(), recordRefresh: jest.fn() };

  beforeEach(() => {
    prisma = makePrisma();
    connections.recordExchange.mockReset();
    connections.recordRefresh.mockReset();
    service = new OAuthFacadeService(
      prisma as unknown as PrismaService,
      makeConfig(),
      connections as unknown as McpConnectionRecorder,
    );
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  describe('registerClient (Dynamic Client Registration)', () => {
    it('rejects when redirect_uris is empty', async () => {
      await expect(service.registerClient({ redirectUris: [] })).rejects.toThrow(OAuthError);
    });

    it('rejects when any redirect_uri is not a valid URL', async () => {
      await expect(service.registerClient({ redirectUris: ['not-a-url'] })).rejects.toThrow(
        OAuthError,
      );
    });

    it('persists the client with a mcp_<hex> client_id and returns DCR metadata', async () => {
      prisma.mcpOAuthClient.create.mockImplementation(({ data }) =>
        Promise.resolve({ ...data, clientName: data.clientName ?? null }),
      );

      const result = await service.registerClient({
        redirectUris: ['https://app.example.com/cb'],
        clientName: 'Test MCP Client',
      });

      const persisted = prisma.mcpOAuthClient.create.mock.calls[0][0].data;
      expect(persisted.clientId).toMatch(/^mcp_[0-9a-f]{32}$/);
      expect(persisted.redirectUris).toEqual(['https://app.example.com/cb']);
      expect(result.client_id).toBe(persisted.clientId);
      expect(result.token_endpoint_auth_method).toBe('none');
      expect(result.grant_types).toEqual(['authorization_code', 'refresh_token']);
    });
  });

  describe('startAuthorization', () => {
    const baseClient = {
      clientId: 'mcp_xxx',
      redirectUris: ['https://app.example.com/cb'],
    };

    it('rejects when the client_id is unknown', async () => {
      prisma.mcpOAuthClient.findUnique.mockResolvedValue(null);

      await expect(
        service.startAuthorization(
          {
            clientId: 'mcp_unknown',
            redirectUri: 'https://app.example.com/cb',
            clientState: 'st',
            clientCodeChallenge: 'cc',
            scope: undefined,
            resource: undefined,
          },
          'https://api.example.com/oauth/callback',
        ),
      ).rejects.toThrow(OAuthError);
    });

    it('rejects when redirect_uri was not registered for this client', async () => {
      prisma.mcpOAuthClient.findUnique.mockResolvedValue(baseClient);

      await expect(
        service.startAuthorization(
          {
            clientId: 'mcp_xxx',
            redirectUri: 'https://evil.example.com/cb',
            clientState: 'st',
            clientCodeChallenge: 'cc',
            scope: undefined,
            resource: undefined,
          },
          'https://api.example.com/oauth/callback',
        ),
      ).rejects.toThrow(OAuthError);
    });

    it('rejects when code_challenge is missing (PKCE is mandatory)', async () => {
      prisma.mcpOAuthClient.findUnique.mockResolvedValue(baseClient);

      await expect(
        service.startAuthorization(
          {
            clientId: 'mcp_xxx',
            redirectUri: 'https://app.example.com/cb',
            clientState: 'st',
            clientCodeChallenge: '',
            scope: undefined,
            resource: undefined,
          },
          'https://api.example.com/oauth/callback',
        ),
      ).rejects.toThrow(/PKCE/);
    });

    it('persists the authorization row and returns a Logto authorize URL with our state and S256 challenge', async () => {
      prisma.mcpOAuthClient.findUnique.mockResolvedValue(baseClient);
      prisma.mcpOAuthAuthorization.create.mockResolvedValue({});

      const { logtoAuthorizeUrl } = await service.startAuthorization(
        {
          clientId: 'mcp_xxx',
          redirectUri: 'https://app.example.com/cb',
          clientState: 'client-state',
          clientCodeChallenge: 'client-challenge-from-mcp',
          scope: 'profile email',
          resource: 'ignored-by-resolveResource',
        },
        'https://api.example.com/oauth/callback',
      );

      const url = new URL(logtoAuthorizeUrl);
      expect(url.origin + url.pathname).toBe('https://logto.example.com/oidc/auth');
      expect(url.searchParams.get('response_type')).toBe('code');
      expect(url.searchParams.get('client_id')).toBe('app-id');
      expect(url.searchParams.get('redirect_uri')).toBe('https://api.example.com/oauth/callback');
      expect(url.searchParams.get('code_challenge_method')).toBe('S256');
      expect(url.searchParams.get('resource')).toBe('https://api.example.com');
      const scopes = (url.searchParams.get('scope') ?? '').split(' ').sort();
      expect(scopes).toEqual(['email', 'offline_access', 'openid', 'profile']);

      // Sem `consent` o oidc-provider descarta o `offline_access` e o Logto não
      // emite refresh token: o Claude caía depois de uma hora (#565).
      expect(url.searchParams.get('prompt')?.split(' ')).toContain('consent');
      // E `login`: sem ele o Logto reaproveita a sessão que o navegador tiver e entrega o
      // código da conta de outra pessoa num computador compartilhado (revisão do #567).
      expect(url.searchParams.get('prompt')?.split(' ')).toContain('login');

      expect(url.searchParams.get('state')).not.toBe('client-state');
      const persisted = prisma.mcpOAuthAuthorization.create.mock.calls[0][0].data;
      expect(persisted.state).toBe(url.searchParams.get('state'));
      expect(persisted.clientCodeChallenge).toBe('client-challenge-from-mcp');
      expect(persisted.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('browserAuthorizeUrl (#565)', () => {
    const logto = 'https://logto.example.com/oidc/auth?client_id=app-id&state=abc';

    it('sem MCP_LOGIN_PAGE_URL, o navegador vai direto ao Logto', () => {
      expect(service.browserAuthorizeUrl(logto)).toBe(logto);
    });

    it('com MCP_LOGIN_PAGE_URL, o navegador vai à tela do Fatia levando a URL do Logto', () => {
      const withPage = new OAuthFacadeService(
        prisma as unknown as PrismaService,
        makeConfig({ MCP_LOGIN_PAGE_URL: 'https://app.example.com/connect' }),
        connections as unknown as McpConnectionRecorder,
      );

      const url = new URL(withPage.browserAuthorizeUrl(logto));

      expect(url.origin + url.pathname).toBe('https://app.example.com/connect');
      expect(url.searchParams.get('authorize')).toBe(logto);
    });
  });

  describe('handleCallback', () => {
    it('rejects unknown state', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(null);

      await expect(service.handleCallback('bogus', 'logto-code')).rejects.toThrow(OAuthError);
    });

    it('rejects expired authorization requests', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue({
        id: 'a1',
        expiresAt: new Date(Date.now() - 1000),
        logtoCode: null,
        clientState: null,
        redirectUri: 'https://app.example.com/cb',
      });

      await expect(service.handleCallback('state', 'logto-code')).rejects.toThrow(/expired/);
    });

    it('rejects when the callback has already been consumed', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue({
        id: 'a1',
        expiresAt: new Date(Date.now() + 60_000),
        logtoCode: 'already-set',
        clientState: null,
        redirectUri: 'https://app.example.com/cb',
      });

      await expect(service.handleCallback('state', 'logto-code')).rejects.toThrow(/consumed/);
    });

    it('persists the logto code, mints our own code, and redirects to the registered URI', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue({
        id: 'a1',
        expiresAt: new Date(Date.now() + 60_000),
        logtoCode: null,
        clientState: 'cli-st',
        redirectUri: 'https://app.example.com/cb',
      });

      const { redirectUrl } = await service.handleCallback('state', 'logto-auth-code');

      const update = prisma.mcpOAuthAuthorization.update.mock.calls[0][0];
      expect(update.data.logtoCode).toBe('logto-auth-code');
      expect(update.data.code).toMatch(/^[A-Za-z0-9_-]+$/);

      const url = new URL(redirectUrl);
      expect(url.origin + url.pathname).toBe('https://app.example.com/cb');
      expect(url.searchParams.get('code')).toBe(update.data.code);
      expect(url.searchParams.get('state')).toBe('cli-st');
    });
  });

  describe('exchangeCode', () => {
    const verifier = 'a'.repeat(64);
    const challenge = s256(verifier);
    const validRow = {
      id: 'a1',
      logtoCode: 'logto-auth-code',
      consumedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      clientId: 'mcp_xxx',
      redirectUri: 'https://app.example.com/cb',
      clientCodeChallenge: challenge,
      logtoCodeVerifier: 'logto-verifier',
      resource: null,
    };

    const validParams = {
      code: 'our-code',
      redirectUri: 'https://app.example.com/cb',
      clientId: 'mcp_xxx',
      codeVerifier: verifier,
    };

    it('rejects when the code is unknown or has no logtoCode', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(null);

      await expect(
        service.exchangeCode(validParams, 'https://api.example.com/oauth/callback'),
      ).rejects.toThrow(OAuthError);
    });

    it('rejects already-used codes', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue({
        ...validRow,
        consumedAt: new Date(),
      });

      await expect(
        service.exchangeCode(validParams, 'https://api.example.com/oauth/callback'),
      ).rejects.toThrow(/already used/);
    });

    it('rejects expired codes', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue({
        ...validRow,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(
        service.exchangeCode(validParams, 'https://api.example.com/oauth/callback'),
      ).rejects.toThrow(/expired/);
    });

    it('rejects client_id mismatch', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);

      await expect(
        service.exchangeCode(
          { ...validParams, clientId: 'mcp_other' },
          'https://api.example.com/oauth/callback',
        ),
      ).rejects.toThrow(/client_id mismatch/);
    });

    it('rejects redirect_uri mismatch', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);

      await expect(
        service.exchangeCode(
          { ...validParams, redirectUri: 'https://other.example.com/cb' },
          'https://api.example.com/oauth/callback',
        ),
      ).rejects.toThrow(/redirect_uri mismatch/);
    });

    it('rejects PKCE failure (verifier does not match stored challenge)', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);

      await expect(
        service.exchangeCode(
          { ...validParams, codeVerifier: 'b'.repeat(64) },
          'https://api.example.com/oauth/callback',
        ),
      ).rejects.toThrow(/PKCE/);
    });

    it('exchanges code with Logto, marks row consumed, and returns the token response', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
      const tokenResponse = {
        access_token: 'logto-access',
        refresh_token: 'logto-refresh',
        token_type: 'Bearer',
        expires_in: 3600,
      };
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => tokenResponse,
      });

      const result = await service.exchangeCode(
        validParams,
        'https://api.example.com/oauth/callback',
      );

      expect(result).toEqual(tokenResponse);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://logto.example.com/oidc/token');
      expect(init.method).toBe('POST');
      expect(init.headers.Authorization).toBe(
        `Basic ${Buffer.from('app-id:app-secret').toString('base64')}`,
      );
      const body = new URLSearchParams(init.body as string);
      expect(body.get('grant_type')).toBe('authorization_code');
      expect(body.get('code')).toBe('logto-auth-code');
      expect(body.get('code_verifier')).toBe('logto-verifier');

      expect(prisma.mcpOAuthAuthorization.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'a1' },
          data: expect.objectContaining({ consumedAt: expect.any(Date) }),
        }),
      );
      expect(prisma.mcpOAuthClient.update).toHaveBeenCalled();
      // #388: a conexão nasce aqui, ligada ao dono do token que o Logto emitiu.
      expect(connections.recordExchange).toHaveBeenCalledWith('mcp_xxx', tokenResponse);
    });

    // Revisão da #388: o Logto já girou o refresh token quando responde. Se a
    // gravação da conexão (provision, Management API, banco lento) segurar a
    // resposta, o cliente pode desistir e perder o único refresh token válido.
    it('gravar a conexão nunca segura a resposta do /oauth/token', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
      const tokenResponse = { access_token: 'acc', refresh_token: 'ref', expires_in: 3600 };
      fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => tokenResponse });
      connections.recordExchange.mockImplementation(() => new Promise(() => undefined));

      const result = await Promise.race([
        service.exchangeCode(validParams, 'https://api.example.com/oauth/callback'),
        new Promise((resolve) => setTimeout(() => resolve('pendurou'), 200)),
      ]);

      expect(result).toEqual(tokenResponse);
    });

    it('throws OAuthError when Logto returns a non-ok response', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
      fetchMock.mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: 'invalid_grant', error_description: 'expired code' }),
      });

      const call = service.exchangeCode(validParams, 'https://api.example.com/oauth/callback');
      await expect(call).rejects.toThrow(/expired code/);
      // RFC 6749 §5.2: o cliente decide pelo `error`. Um 401 do Nest com `message`
      // faria o Claude repetir a chamada em laço em vez de refazer o login.
      await expect(call).rejects.toBeInstanceOf(OAuthError);
      await expect(call).rejects.toMatchObject({ code: 'invalid_grant' });
      expect(connections.recordExchange).not.toHaveBeenCalled();
    });

    // Revisão da #388: `invalid_grant` faz o Claude jogar fora o refresh token e
    // pedir o login de novo. Só pode sair quando o Logto disse isso mesmo; Logto
    // fora do ar ou facade mal configurado são falhas nossas, com 5xx.
    it.each([
      ['Logto fora do ar (502 sem corpo)', 502, {}, 'temporarily_unavailable', 503],
      ['Logto devolve 500 com server_error', 500, { error: 'server_error' }, 'server_error', 500],
      [
        'Logto devolve temporarily_unavailable',
        503,
        { error: 'temporarily_unavailable' },
        'temporarily_unavailable',
        503,
      ],
      [
        'segredo do facade errado (invalid_client)',
        401,
        { error: 'invalid_client' },
        'server_error',
        500,
      ],
      [
        'resource mal configurado (invalid_target)',
        400,
        { error: 'invalid_target' },
        'server_error',
        500,
      ],
      [
        'app do facade sem o grant (unauthorized_client)',
        400,
        { error: 'unauthorized_client' },
        'server_error',
        500,
      ],
      ['código que não conhecemos', 400, { error: 'algo_novo' }, 'server_error', 500],
    ])('%s não vira invalid_grant', async (_caso, status, body, code, httpStatus) => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
      fetchMock.mockResolvedValue({ ok: false, status, json: async () => body });

      const err = await service
        .exchangeCode(validParams, 'https://api.example.com/oauth/callback')
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(OAuthError);
      expect(err).toMatchObject({ code, response: { error: code } });
      expect((err as OAuthError).getStatus()).toBe(httpStatus);
    });

    it('Logto inalcançável (fetch rejeita) sai como temporarily_unavailable', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));

      const err = await service
        .exchangeCode(validParams, 'https://api.example.com/oauth/callback')
        .catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'temporarily_unavailable' });
      expect((err as OAuthError).getStatus()).toBe(503);
    });

    it('página de erro do proxy (corpo que não é JSON) não vira invalid_grant', async () => {
      prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
      fetchMock.mockResolvedValue({
        ok: false,
        status: 504,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      });

      await expect(
        service.exchangeCode(validParams, 'https://api.example.com/oauth/callback'),
      ).rejects.toMatchObject({ code: 'temporarily_unavailable' });
    });

    it.each(['invalid_request', 'invalid_scope', 'unsupported_grant_type'])(
      '%s do Logto é repassado como veio, com 400',
      async (code) => {
        prisma.mcpOAuthAuthorization.findUnique.mockResolvedValue(validRow);
        fetchMock.mockResolvedValue({
          ok: false,
          status: 400,
          json: async () => ({ error: code }),
        });

        const err = await service
          .exchangeCode(validParams, 'https://api.example.com/oauth/callback')
          .catch((e: unknown) => e);
        expect(err).toMatchObject({ code });
        expect((err as OAuthError).getStatus()).toBe(400);
      },
    );
  });

  describe('refreshToken', () => {
    it('calls Logto with grant_type=refresh_token and forwards the audience', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'new-access' }),
      });

      const result = await service.refreshToken({ refreshToken: 'old-refresh' });

      expect(result).toEqual({ access_token: 'new-access' });
      const body = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(body.get('grant_type')).toBe('refresh_token');
      expect(body.get('refresh_token')).toBe('old-refresh');
      expect(body.get('resource')).toBe('https://api.example.com');
    });

    it('renova a conexão pelo refresh token apresentado, não pelo client_id (#388)', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'new-access' }),
      });

      await service.refreshToken({ refreshToken: 'old-refresh', clientId: 'mcp_yyy' });

      expect(connections.recordRefresh).toHaveBeenCalledWith(
        'old-refresh',
        { access_token: 'new-access' },
        'mcp_yyy',
      );
    });

    it('refresh sem client_id funciona e também renova a conexão', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'new-access' }),
      });

      await expect(service.refreshToken({ refreshToken: 'old-refresh' })).resolves.toEqual({
        access_token: 'new-access',
      });
      expect(connections.recordRefresh).toHaveBeenCalledWith(
        'old-refresh',
        { access_token: 'new-access' },
        undefined,
      );
    });

    it('gravar a conexão nunca segura a resposta do refresh', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'new-access' }),
      });
      connections.recordRefresh.mockImplementation(() => new Promise(() => undefined));

      const result = await Promise.race([
        service.refreshToken({ refreshToken: 'old-refresh', clientId: 'mcp_yyy' }),
        new Promise((resolve) => setTimeout(() => resolve('pendurou'), 200)),
      ]);

      expect(result).toEqual({ access_token: 'new-access' });
    });

    it('refresh recusado pelo Logto sai como invalid_grant, o que faz o cliente refazer o login', async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: 'invalid_grant', error_description: 'grant expired' }),
      });

      await expect(service.refreshToken({ refreshToken: 'velho' })).rejects.toMatchObject({
        code: 'invalid_grant',
        response: { error: 'invalid_grant', error_description: 'grant expired' },
      });
    });

    it('refresh com o Logto fora do ar não manda o cliente descartar o refresh token', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 502, json: async () => ({}) });

      const err = await service.refreshToken({ refreshToken: 'bom' }).catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'temporarily_unavailable' });
      expect((err as OAuthError).getStatus()).toBe(503);
    });

    it('omits scope from the request when not provided', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'x' }),
      });

      await service.refreshToken({ refreshToken: 'r' });

      const body = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(body.has('scope')).toBe(false);
    });

    it('não repassa o scope do cliente: read/write do discovery não existem no Logto (#565)', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'x' }),
      });

      await service.refreshToken({ refreshToken: 'r', scope: 'read write' });

      const body = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(body.has('scope')).toBe(false);
    });

    describe('o mesmo refresh token de novo logo depois (#565)', () => {
      const rotated = { access_token: 'novo-access', refresh_token: 'novo-refresh' };

      it('um cliente que perdeu a resposta da rotação recebe a mesma resposta, sem ir ao Logto', async () => {
        fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => rotated });

        const first = await service.refreshToken({ refreshToken: 'velho' });
        const retry = await service.refreshToken({ refreshToken: 'velho' });

        // O Logto revoga a concessão inteira quando o token girado volta depois
        // de 3 s: a segunda ida ao Logto derrubaria a conexão.
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(retry).toEqual(first);
        expect(connections.recordRefresh).toHaveBeenCalledTimes(1);
      });

      it('dois refresh ao mesmo tempo com o mesmo token vão uma vez só ao Logto', async () => {
        let resolve!: (v: unknown) => void;
        fetchMock.mockReturnValue(new Promise((r) => (resolve = r)));

        const both = Promise.all([
          service.refreshToken({ refreshToken: 'velho' }),
          service.refreshToken({ refreshToken: 'velho' }),
        ]);
        resolve({ ok: true, status: 200, json: async () => rotated });

        await expect(both).resolves.toEqual([rotated, rotated]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });

      it('erro não fica guardado: a nova tentativa vai ao Logto', async () => {
        fetchMock
          .mockResolvedValueOnce({ ok: false, status: 502, json: async () => ({}) })
          .mockResolvedValueOnce({ ok: true, status: 200, json: async () => rotated });

        await expect(service.refreshToken({ refreshToken: 'velho' })).rejects.toMatchObject({
          code: 'temporarily_unavailable',
        });
        await expect(service.refreshToken({ refreshToken: 'velho' })).resolves.toEqual(rotated);
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      it('passada a janela, o token volta a ir ao Logto', async () => {
        const now = jest.spyOn(Date, 'now');
        try {
          now.mockReturnValue(1_000_000);
          fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => rotated });
          await service.refreshToken({ refreshToken: 'velho' });

          now.mockReturnValue(1_000_000 + 61_000);
          await service.refreshToken({ refreshToken: 'velho' });

          expect(fetchMock).toHaveBeenCalledTimes(2);
        } finally {
          now.mockRestore();
        }
      });

      it('a resposta guardada sai da memória quando a janela passa, sem esperar o mapa encher', async () => {
        jest.useFakeTimers();
        try {
          fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => rotated });
          await service.refreshToken({ refreshToken: 'velho' });
          const replay = (service as unknown as { refreshReplay: Map<string, unknown> })
            .refreshReplay;
          expect(replay.size).toBe(1);

          jest.advanceTimersByTime(61_000);

          // Tokens de quem renovou não ficam na memória até a API reiniciar.
          expect(replay.size).toBe(0);
        } finally {
          jest.useRealTimers();
        }
      });

      it('outro refresh token não aproveita a resposta guardada', async () => {
        fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => rotated });

        await service.refreshToken({ refreshToken: 'velho' });
        await service.refreshToken({ refreshToken: 'outro' });

        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
    });
  });
});
