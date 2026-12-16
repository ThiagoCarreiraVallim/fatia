import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { THROTTLERS } from '../common/throttlers';
import { OAuthFacadeController } from '../auth/oauth-facade.controller';
import { OAuthFacadeService } from '../auth/oauth-facade.service';

/**
 * Revisão adversarial do #582. Produção está atrás do proxy da Cloudflare
 * (`api.fat.ia.br` resolve para 104.21.x/172.67.x, `server: cloudflare`, `cf-ray`).
 * A Cloudflare acrescenta o IP do cliente no XFF e manda `CF-Connecting-IP`; o
 * Traefik, então, acrescenta quem conectou nele: o nó da Cloudflare. O "último
 * salto do XFF" é o nó da CF, não o cliente.
 *
 * Os cabeçalhos abaixo são os que chegam na API: `<cliente>, <nó da CF>`.
 */
describe('#582 revisão: limite do /oauth/* atrás da Cloudflare', () => {
  let app: INestApplication;
  let base: string;
  const facade = { registerClient: jest.fn().mockResolvedValue({ client_id: 'c-1' }) };

  beforeEach(async () => {
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(THROTTLERS)],
      controllers: [OAuthFacadeController],
      providers: [{ provide: OAuthFacadeService, useValue: facade }],
    }).compile();
    app = modulo.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  const CF_EDGE = '172.70.42.7'; // um IP de saída da Cloudflare para a origem
  const register = (cliente: string) =>
    fetch(`${base}/oauth/register`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': `${cliente}, ${CF_EDGE}`,
        'cf-connecting-ip': cliente,
      },
      body: JSON.stringify({ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }),
    });

  it('um atacante que esgota o balde não derruba o DCR da Anthropic que passa pelo mesmo nó', async () => {
    const atacante = '203.0.113.66';
    for (let i = 0; i < 601; i++) await register(atacante);
    // A Anthropic (outro cliente) chega pelo mesmo nó da Cloudflare.
    expect((await register('160.79.104.10')).status).toBe(201);
  });
});
