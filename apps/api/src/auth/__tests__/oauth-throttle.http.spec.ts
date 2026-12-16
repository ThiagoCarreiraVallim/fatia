import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { THROTTLERS } from '../../common/throttlers';
import { OAuthDiscoveryController } from '../oauth-discovery.controller';
import { OAuthFacadeController } from '../oauth-facade.controller';
import { OAuthFacadeService } from '../oauth-facade.service';

/**
 * O limite do `/oauth/*` vale de verdade (#576). O `ThrottlerModule` não é `APP_GUARD` neste
 * projeto: sem o guard na rota, o `@Throttle` do controller era inerte, e qualquer um chamava
 * `/oauth/register` em laço para inflar a `McpOAuthClient`.
 *
 * O módulo sobe com os baldes reais (`THROTTLERS`): o guard aplica todos os nomeados, e o
 * `default` de 100/min valendo junto com o `oauth` derrubaria o tráfego legítimo agregado do
 * egress da Anthropic (`160.79.104.0/21`) e do ChatGPT (`chatgpt-connectors.json`).
 */
describe('limite do /oauth/* (HTTP)', () => {
  let app: INestApplication;
  let base: string;
  const facade = {
    registerClient: jest.fn().mockResolvedValue({ client_id: 'c-1' }),
    refreshToken: jest.fn().mockResolvedValue({ access_token: 'a', token_type: 'Bearer' }),
  };

  beforeEach(async () => {
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(THROTTLERS)],
      controllers: [OAuthFacadeController, OAuthDiscoveryController],
      providers: [{ provide: OAuthFacadeService, useValue: facade }],
    }).compile();
    app = modulo.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  // O Traefik acrescenta o IP de quem chamou no fim do X-Forwarded-For; é ele que conta.
  const register = (ip: string) =>
    fetch(`${base}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }),
    });
  const refresh = (ip: string) =>
    fetch(`${base}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: 'r' }),
    });

  /** `n` chamadas em sequência; devolve os status. */
  async function callTimes(n: number, fn: () => Promise<Response>): Promise<number[]> {
    const status: number[] = [];
    for (let i = 0; i < n; i++) status.push((await fn()).status);
    return status;
  }

  it('o DCR aceita 600 por minuto do mesmo IP e recusa o 601º com 429', async () => {
    const ip = '160.79.104.10';
    const status = await callTimes(600, () => register(ip));
    expect(status.filter((s) => s !== 201)).toEqual([]);
    expect((await register(ip)).status).toBe(429);
  });

  it('outro IP da mesma faixa da Anthropic tem o próprio balde', async () => {
    await callTimes(601, () => register('160.79.104.10'));
    expect((await register('160.79.104.11')).status).toBe(201);
  });

  it('o token endpoint tem o mesmo limite, num balde separado do DCR', async () => {
    const ip = '203.0.113.9';
    await callTimes(601, () => register(ip));
    const status = await callTimes(600, () => refresh(ip));
    expect(status.filter((s) => s !== 200)).toEqual([]);
    expect((await refresh(ip)).status).toBe(429);
  });

  it('o discovery continua isento', async () => {
    const ip = '160.79.104.12';
    const status = await callTimes(700, () =>
      fetch(`${base}/.well-known/oauth-authorization-server`, {
        headers: { 'x-forwarded-for': ip },
      }),
    );
    expect(status.filter((s) => s !== 200)).toEqual([]);
  });
});
