import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OAuthDiscoveryController } from '../oauth-discovery.controller';

/**
 * Verificação de domínio do diretório de plugins do ChatGPT (#569). O portal gera um token e
 * busca `https://<host do MCP>/.well-known/openai-apps-challenge`; a resposta tem de ser "only
 * the exact token—not JSON". O dono cola o token na env `OPENAI_APPS_CHALLENGE`.
 */
describe('GET /.well-known/openai-apps-challenge (HTTP)', () => {
  let app: INestApplication;
  let base: string;
  const original = process.env.OPENAI_APPS_CHALLENGE;

  beforeEach(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [OAuthDiscoveryController],
    }).compile();
    app = modulo.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await app.close();
    if (original === undefined) delete process.env.OPENAI_APPS_CHALLENGE;
    else process.env.OPENAI_APPS_CHALLENGE = original;
  });

  const challenge = () => fetch(`${base}/.well-known/openai-apps-challenge`);

  it('devolve exatamente o token, em text/plain e sem JSON', async () => {
    process.env.OPENAI_APPS_CHALLENGE = 'oa-challenge-3f9c2a71';
    const r = await challenge();
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/^text\/plain/);
    expect(await r.text()).toBe('oa-challenge-3f9c2a71');
  });

  it('não devolve a quebra de linha que veio colada na env', async () => {
    process.env.OPENAI_APPS_CHALLENGE = '  oa-challenge-3f9c2a71\n';
    expect(await (await challenge()).text()).toBe('oa-challenge-3f9c2a71');
  });

  it('sem a env, ou com ela vazia, responde 404', async () => {
    delete process.env.OPENAI_APPS_CHALLENGE;
    expect((await challenge()).status).toBe(404);
    process.env.OPENAI_APPS_CHALLENGE = '   ';
    expect((await challenge()).status).toBe(404);
  });
});
