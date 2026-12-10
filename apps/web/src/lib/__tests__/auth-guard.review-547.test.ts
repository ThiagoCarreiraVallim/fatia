import { beforeEach, describe, expect, it } from 'vitest';
import { allowRequest, rateLimitKeyOfIp, resetRateLimitsForTests } from '@/lib/auth-guard';

/** Achado da revisão do #547: vermelho antes da correção. */
describe('allowRequest (revisão do #547)', () => {
  beforeEach(() => resetRateLimitsForTests());

  it('quem passa de 10 mil chaves numa janela não zera o bloqueio dos outros', () => {
    const now = 1_000_000;
    const window = 10 * 60 * 1000;
    for (let i = 0; i < 6; i += 1) allowRequest('code:203.0.113.7', 5, window, now);
    expect(allowRequest('code:203.0.113.7', 5, window, now)).toBe(false);

    // 10 001 IPs (um /64 de IPv6 tem 2^64) dentro da mesma janela.
    for (let i = 0; i < 10_001; i += 1)
      allowRequest(`code:2001:db8::${i.toString(16)}`, 5, window, now + 1);

    // Antes: `WINDOWS.clear()` apagava os contadores vivos e o IP bloqueado voltava a passar.
    expect(allowRequest('code:203.0.113.7', 5, window, now + 2)).toBe(false);
  });
});

describe('rateLimitKeyOfIp', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['2001:db8:1:2::1', '2001:db8:1:2::/64'],
    ['2001:db8:1:2:ffff:ffff:ffff:ffff', '2001:db8:1:2::/64'],
    ['2001:0DB8:0001:0002::9', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['::ffff:198.51.100.4', '198.51.100.4'],
    ['[2001:db8:1:2::5]', '2001:db8:1:2::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
  ])('%s → %s', (ip, key) => {
    expect(rateLimitKeyOfIp(ip)).toBe(key);
  });

  it('o mesmo /64 escrito de jeitos diferentes cai na mesma chave', () => {
    expect(rateLimitKeyOfIp('2001:db8:1:2::a')).toBe(rateLimitKeyOfIp('2001:db8:1:2:0:0:0:b'));
  });
});
