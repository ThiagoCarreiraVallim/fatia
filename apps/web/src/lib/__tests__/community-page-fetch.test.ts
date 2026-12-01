import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const hdrs = vi.hoisted(() => ({ value: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => hdrs.value }));

import { fetchInviteState, fetchPublicCommunity } from '../community-page.server';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);
const TOKEN = 'a'.repeat(43);

/**
 * Revisão #508: o SSR repassa o IP do visitante assinado, e um 429 da API
 * vira erro temporário, nunca "não encontrada" nem "convite inválido".
 */
describe('leituras públicas do SSR (#416)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    hdrs.value = new Headers();
  });

  it('429 e API fora viram "unavailable", e 404 continua "não encontrada"', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    expect(await fetchPublicCommunity('academia-demo')).toBe('unavailable');
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    expect(await fetchPublicCommunity('academia-demo')).toBe('unavailable');
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }));
    expect(await fetchPublicCommunity('academia-demo')).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    expect((await fetchInviteState(TOKEN)).state).toBe('unavailable');
  });

  it('com o segredo, manda o IP do visitante assinado', async () => {
    vi.stubEnv('CLIENT_IP_SECRET', 'segredo-de-teste-1234567890');
    hdrs.value = new Headers({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9' });
    fetchMock.mockResolvedValueOnce(new Response('{"state":"valid"}', { status: 200 }));
    await fetchInviteState(TOKEN);
    const sent = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(sent.get('x-fatia-client-ip')).toBe('203.0.113.9');
    const [ts, sig] = sent.get('x-fatia-client-ip-sig')!.split('.');
    const want = createHmac('sha256', 'segredo-de-teste-1234567890')
      .update(`203.0.113.9|${ts}`)
      .digest('base64url');
    expect(sig).toBe(want);
  });

  it('sem o segredo, não manda cabeçalho de IP', async () => {
    hdrs.value = new Headers({ 'x-forwarded-for': '203.0.113.9' });
    fetchMock.mockResolvedValueOnce(new Response('{"state":"valid"}', { status: 200 }));
    await fetchInviteState(TOKEN);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('x-fatia-client-ip')).toBeNull();
  });
});
