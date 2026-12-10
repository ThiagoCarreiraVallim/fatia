import { createHmac } from 'node:crypto';
import { chatClientFromUserAgent, traceUserFor } from '../agent-trace';

/**
 * O que a API diz ao agente só para o Langfuse (#546): quem pediu, em pseudônimo, e de
 * onde a pessoa fala. Nada disso decide coisa alguma; é agrupamento e filtro no painel.
 */
describe('traceUserFor', () => {
  it('é o HMAC do agente (32 hex), nunca o id', () => {
    const id = '6a1f0f8e-3d0e-4d8f-9a55-0c1d2e3f4a5b';
    const esperado = createHmac('sha256', 'k').update(id).digest('hex').slice(0, 32);
    expect(traceUserFor(id, ' k ')).toBe(esperado);
    expect(traceUserFor(id, '')).toBe(
      createHmac('sha256', 'fatia-agent').update(id).digest('hex').slice(0, 32),
    );
  });
});

describe('chatClientFromUserAgent', () => {
  it.each([
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', 'web'],
    ['okhttp/4.12.0', 'app'],
    ['Fatia/42 CFNetwork/1568.200.51 Darwin/24.1.0', 'app'],
    ['Expo/2.32.1 CFNetwork/1568 Darwin/24.1.0', 'app'],
    ['curl/8.5.0', undefined],
    [undefined, undefined],
  ])('%s → %s', (ua, esperado) => {
    expect(chatClientFromUserAgent(ua)).toBe(esperado);
  });
});
