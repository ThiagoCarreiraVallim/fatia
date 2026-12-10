import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PASSWORD_POLICY } from '@fatia/api-client';
import { loadPasswordPolicy, loadSocialTargets } from '../social-targets';

describe('loadSocialTargets', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lê os conectores da página pública do Logto', async () => {
    vi.stubEnv('LOGTO_ENDPOINT', 'https://auth.example.com/');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ socialConnectors: [{ id: 'x', target: 'apple' }] })),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadSocialTargets()).resolves.toEqual(['apple']);
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://auth.example.com/api/.well-known/sign-in-exp',
    );
  });

  it('com o Logto fora do ar, nenhum botão social', async () => {
    vi.stubEnv('LOGTO_ENDPOINT', 'https://auth.example.com');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(loadSocialTargets()).resolves.toEqual([]);
  });
});

describe('loadPasswordPolicy', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lê a política de senha do Logto, completando o que falta (#541)', async () => {
    vi.stubEnv('LOGTO_ENDPOINT', 'https://auth.example.com');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ passwordPolicy: { length: { min: 12 } } })),
        ),
    );
    const policy = await loadPasswordPolicy();
    expect(policy.length).toEqual({ min: 12, max: 256 });
    expect(policy.rejects.pwned).toBe(true);
  });

  it('com o Logto fora do ar, a política padrão', async () => {
    vi.stubEnv('LOGTO_ENDPOINT', 'https://auth.example.com');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(loadPasswordPolicy()).resolves.toEqual(DEFAULT_PASSWORD_POLICY);
  });
});
