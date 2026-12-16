import { describe, expect, it } from 'vitest';
import { forwardedClientIp, isCloudflareIp } from '../client-ip';

describe('isCloudflareIp', () => {
  it.each([
    ['172.70.42.7', true],
    ['104.16.0.1', true],
    ['131.0.75.255', true],
    ['2a06:98c0:3600::103', true],
    ['2606:4700:10::ac43:1', true],
    ['::ffff:162.158.1.20', true],
    ['160.79.104.10', false],
    ['203.0.113.66', false],
    ['2001:db8::1', false],
    ['2a06:98d0::1', false],
    ['não é ip', false],
    ['999.1.1.1', false],
  ])('%s → %s', (ip, esperado) => {
    expect(isCloudflareIp(ip)).toBe(esperado);
  });
});

describe('forwardedClientIp', () => {
  it('fora da Cloudflare vale o último salto, e o CF-Connecting-IP forjado não', () => {
    expect(forwardedClientIp('1.2.3.4, 198.51.100.7', '203.0.113.66')).toBe('198.51.100.7');
  });

  it('de um nó da Cloudflare vale o CF-Connecting-IP (IPv4 e IPv6)', () => {
    expect(forwardedClientIp('172.70.42.7', '203.0.113.66')).toBe('203.0.113.66');
    expect(forwardedClientIp('2a06:98c0::1', '2001:db8:1:2::9')).toBe('2001:db8:1:2::9');
  });

  it('de um nó da Cloudflare sem o cabeçalho (ou com lixo nele) vale o salto anterior', () => {
    expect(forwardedClientIp('203.0.113.66, 162.158.1.20', undefined)).toBe('203.0.113.66');
    expect(forwardedClientIp('203.0.113.66, 162.158.1.20', 'lixo')).toBe('203.0.113.66');
  });

  it('só o nó, sem nada antes: fica o nó', () => {
    expect(forwardedClientIp('162.158.1.20', undefined)).toBe('162.158.1.20');
  });

  it('sem X-Forwarded-For devolve undefined', () => {
    expect(forwardedClientIp(undefined, '203.0.113.66')).toBeUndefined();
    expect(forwardedClientIp('', null)).toBeUndefined();
  });
});
