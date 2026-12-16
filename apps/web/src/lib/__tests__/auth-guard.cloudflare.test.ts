import { describe, expect, it } from 'vitest';
import { requestIp } from '@/lib/auth-guard';

/**
 * Revisão do #582: a web está atrás do proxy da Cloudflare, e o último salto do X-Forwarded-For
 * é o nó da CF. Sem olhar o `CF-Connecting-IP`, todo visitante do mesmo nó dividia um teto.
 */
describe('requestIp atrás da Cloudflare', () => {
  const req = (headers: Record<string, string>) =>
    new Request('https://app.example/x', { headers });

  it('nó IPv4 da Cloudflare: vale o CF-Connecting-IP', () => {
    expect(
      requestIp(req({ 'x-forwarded-for': '172.70.42.7', 'cf-connecting-ip': '203.0.113.66' })),
    ).toBe('203.0.113.66');
  });

  it('nó IPv6 da Cloudflare: o CF-Connecting-IP IPv6 conta pelo /64', () => {
    expect(
      requestIp(
        req({ 'x-forwarded-for': '2606:4700:10::ac43:1', 'cf-connecting-ip': '2001:db8:1:2::9' }),
      ),
    ).toBe('2001:db8:1:2::/64');
  });

  it('fora da Cloudflare, o CF-Connecting-IP forjado é ignorado', () => {
    expect(
      requestIp(req({ 'x-forwarded-for': '198.51.100.7', 'cf-connecting-ip': '203.0.113.66' })),
    ).toBe('198.51.100.7');
  });
});
