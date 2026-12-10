import { beforeEach, describe, expect, it } from 'vitest';
import { allowRequest, resetRateLimitsForTests } from '@/lib/auth-guard';

/** Revisão adversarial do #547: fica VERMELHO no código do PR. */
describe('#547 adversarial — allowRequest', () => {
  beforeEach(() => resetRateLimitsForTests());

  it('quem passa de 10 mil chaves numa janela não zera o bloqueio dos outros', () => {
    const now = 1_000_000;
    const window = 10 * 60 * 1000;
    for (let i = 0; i < 6; i += 1) allowRequest('code:203.0.113.7', 5, window, now);
    expect(allowRequest('code:203.0.113.7', 5, window, now)).toBe(false);

    // 10 001 IPs (um /64 de IPv6 tem 2^64) dentro da mesma janela.
    for (let i = 0; i < 10_001; i += 1)
      allowRequest(`code:2001:db8::${i.toString(16)}`, 5, window, now + 1);

    // No PR: `WINDOWS.clear()` apaga todos os contadores vivos e o IP bloqueado volta a passar.
    expect(allowRequest('code:203.0.113.7', 5, window, now + 2)).toBe(false);
  });
});
