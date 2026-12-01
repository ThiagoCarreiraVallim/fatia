import { describe, expect, it, vi } from 'vitest';
import { createDevLogger } from '../dev-log';

/**
 * Com a API fora do ar, cada tela que consulta registra um aviso. Sem deduplicar, o LogBox do
 * Expo enche com o mesmo aviso dezenas de vezes (revisão do #502).
 */
describe('createDevLogger', () => {
  it('a mesma mensagem dentro da janela sai uma vez só', () => {
    const warn = vi.fn();
    let now = 0;
    const log = createDevLogger({ warn, now: () => now, windowMs: 5_000 });
    log('[api] GET /api/a falhou (offline)', new Error('x'));
    now = 1_000;
    log('[api] GET /api/a falhou (offline)', new Error('x'));
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('depois da janela, a mesma mensagem volta a sair', () => {
    const warn = vi.fn();
    let now = 0;
    const log = createDevLogger({ warn, now: () => now, windowMs: 5_000 });
    log('m', null);
    now = 5_001;
    log('m', null);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('mensagens diferentes não se escondem', () => {
    const warn = vi.fn();
    const log = createDevLogger({ warn, now: () => 0, windowMs: 5_000 });
    log('a', null);
    log('b', null);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
