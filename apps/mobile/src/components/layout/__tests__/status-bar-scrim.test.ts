import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  STATUS_BAR_SCRIM_FADE_PX,
  statusBarScrimHeight,
  statusBarScrimOpacity,
} from '../status-bar-scrim';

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

/**
 * No topo, a faixa fica invisível: no iOS o `progressViewOffset` não existe, e uma faixa opaca
 * esconderia o spinner do "puxar para atualizar" (que aparece com o deslocamento negativo).
 */
describe('statusBarScrimOpacity', () => {
  it('no topo e puxando para atualizar, invisível', () => {
    expect(statusBarScrimOpacity(0)).toBe(0);
    expect(statusBarScrimOpacity(-80)).toBe(0);
  });

  it('aparece aos poucos nos primeiros pixels rolados', () => {
    const meio = statusBarScrimOpacity(STATUS_BAR_SCRIM_FADE_PX / 2);
    expect(meio).toBeGreaterThan(0);
    expect(meio).toBeLessThan(1);
  });

  it('depois disso, opaca', () => {
    expect(statusBarScrimOpacity(STATUS_BAR_SCRIM_FADE_PX)).toBe(1);
    expect(statusBarScrimOpacity(600)).toBe(1);
  });
});

/**
 * `Screen` importa Reanimated e React Native, que não rodam no Node; a ligação é conferida no
 * fonte, como em `drawer-motion.test.ts`. Quebra se a faixa sair da tela ou perder o scroll.
 */
const ROOT = path.resolve(__dirname, '../../../..');
const read = (f: string) => {
  try {
    return readFileSync(path.join(ROOT, f), 'utf8');
  } catch {
    return '';
  }
};

describe('a faixa está montada no Screen', () => {
  const screen = read('src/components/layout/screen.tsx');
  const view = read('src/components/layout/status-bar-scrim-view.tsx');

  it('o Screen desenha a faixa com a altura calculada e o deslocamento do scroll', () => {
    expect(screen).toMatch(
      /statusBarScrimHeight\(\{\s*safeTop: insets\.top,\s*hasTopBar: comBarra\s*\}\)/,
    );
    expect(screen).toMatch(/<StatusBarScrim\s+height=\{scrim\}\s+scrollY=\{scrollY\}\s*\/>/);
    // A faixa vem antes da TopBar: com barra de topo ela tem altura 0 e não cobre nada.
    expect(screen.indexOf('<StatusBarScrim')).toBeLessThan(screen.indexOf('<TopBar'));
  });

  it('o scroll do Screen alimenta o deslocamento que a faixa lê', () => {
    expect(screen).toMatch(/useChromeScrollHandler\(scrollY\)/);
  });

  it('a faixa não pega toque, tem o fundo da tela e liga a opacidade ao scroll', () => {
    expect(view).toMatch(/pointerEvents="none"/);
    expect(view).toMatch(/bg-background/);
    expect(view).toMatch(/statusBarScrimOpacity\(scrollY\.value\)/);
  });
});
