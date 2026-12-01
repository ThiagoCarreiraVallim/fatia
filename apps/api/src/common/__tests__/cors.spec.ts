import { corsFor } from '../cors';

/**
 * O CORS da API (#415): a web logada fala com a API com cookie; o site estático só manda o pedido
 * de demonstração. A origem do site vale só nas rotas `/api/public/` e sem credenciais.
 */
describe('corsFor', () => {
  const decide = corsFor({ webOrigin: 'https://app.fatia.test', siteOrigin: 'https://fatia.test' });
  const ask = (url: string, origin?: string) =>
    new Promise<Record<string, unknown>>((resolve, reject) =>
      decide({ url, headers: origin ? { origin } : {} }, (err, opts) =>
        err ? reject(err) : resolve(opts ?? {}),
      ),
    );

  it('a web segue com cookie em qualquer rota', async () => {
    expect(await ask('/api/users/me', 'https://app.fatia.test')).toMatchObject({
      origin: 'https://app.fatia.test',
      credentials: true,
    });
  });

  it('o site chama as rotas públicas, sem cookie', async () => {
    expect(await ask('/api/public/demo-requests', 'https://fatia.test')).toMatchObject({
      origin: 'https://fatia.test',
      credentials: false,
    });
  });

  it('o site não chama o resto da API', async () => {
    const opts = await ask('/api/users/me', 'https://fatia.test');
    expect(opts.origin).toBe('https://app.fatia.test');
  });

  it('sem origem do site configurada, nada muda', async () => {
    const semSite = corsFor({ webOrigin: 'https://app.fatia.test' });
    const opts = await new Promise<Record<string, unknown>>((resolve) =>
      semSite(
        { url: '/api/public/demo-requests', headers: { origin: 'https://fatia.test' } },
        (_e, o) => resolve(o ?? {}),
      ),
    );
    expect(opts.origin).toBe('https://app.fatia.test');
  });
});
