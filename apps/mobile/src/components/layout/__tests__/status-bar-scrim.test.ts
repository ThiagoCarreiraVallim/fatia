import { describe, expect, it } from 'vitest';
import { statusBarScrimHeight } from '../status-bar-scrim';

/**
 * As abas (Hoje, Nutrição, Treino, Comunidade, Você) não têm barra de topo, e o conteúdo rolava
 * por baixo do relógio sem fundo (#501): "NUTRIÇÃO" aparecia atrás da hora. A faixa da área
 * segura ganha o fundo da tela; com a barra de topo, ela mesma já cobre.
 */
describe('statusBarScrimHeight', () => {
  it('sem barra de topo, cobre a área segura inteira', () => {
    expect(statusBarScrimHeight({ safeTop: 48, hasTopBar: false })).toBe(48);
  });

  it('com barra de topo, não precisa (a barra tem fundo e área segura)', () => {
    expect(statusBarScrimHeight({ safeTop: 48, hasTopBar: true })).toBe(0);
  });

  it('sem área segura, nada', () => {
    expect(statusBarScrimHeight({ safeTop: 0, hasTopBar: false })).toBe(0);
  });
});
