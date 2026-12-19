import { describe, expect, it } from 'vitest';
import { composite, contrastRatio } from '../contrast';
import { SOFT_TOKENS, THEMES, palettes, type TokenName } from '../tokens';

/**
 * Texto sobre superfície precisa de 4,5:1 nos dois temas (WCAG 1.4.3).
 *
 * As cores de dado (macros, água, passos) e de estado só são texto sobre o
 * fundo e o cartão; texto principal e secundário passam também no `muted`.
 * Rótulos pequenos e ações também aparecem sobre a superfície selecionada.
 */
const TEXT_ON: Record<string, TokenName[]> = {
  foreground: ['background', 'card', 'muted', 'surface-3', 'sunken'],
  'muted-foreground': ['background', 'card', 'muted', 'surface-3', 'sunken'],
  'faint-foreground': ['background', 'card', 'muted', 'surface-3', 'sunken'],
  kcal: ['background', 'card'],
  protein: ['background', 'card'],
  carbs: ['background', 'card'],
  fat: ['background', 'card'],
  water: ['background', 'card'],
  steps: ['background', 'card'],
  danger: ['background', 'card'],
  warning: ['background', 'card'],
  success: ['background', 'card'],
  info: ['background', 'card'],
  ok: ['background', 'card'],
  'primary-text': ['background', 'card', 'muted', 'surface-3'],
};

describe.each(THEMES)('tema %s', (theme) => {
  const p = palettes[theme];

  for (const [text, surfaces] of Object.entries(TEXT_ON)) {
    it.each(surfaces)(`--${text} sobre --%s passa 4,5:1`, (surface) => {
      expect(contrastRatio(p[text as TokenName], p[surface])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it.each([
    ['primary', 'primary-foreground'],
    ['destructive', 'destructive-foreground'],
    ['brand', 'brand-foreground'],
    ['foreground', 'background'],
  ] as const)('--%s com --%s (botão) passa 4,5:1', (bg, fg) => {
    expect(contrastRatio(p[bg], p[fg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['background', 'card', 'muted', 'surface-3'] as const)(
    'o limite de um campo sobre %s passa 3:1',
    (surface) => expect(contrastRatio(p.input, p[surface])).toBeGreaterThanOrEqual(3),
  );

  it('o anel de foco (--ring) tem 3:1 sobre o fundo (WCAG 1.4.11)', () => {
    expect(contrastRatio(p.ring, p.background)).toBeGreaterThanOrEqual(3);
  });
});

/**
 * Selos e chips (#526): texto verde sobre o verde translúcido. Na web o fundo é
 * `bg-primary-soft` ou `bg-primary/10`, `/15` e `/20`; no app e no site,
 * `bg-primary/10` e `/15`. O chip fica sobre o fundo da tela ou sobre o cartão.
 * `text-primary` aponta para `--primary-text` nos três.
 */
describe.each(THEMES)('selos e chips no tema %s', (theme) => {
  const p = palettes[theme];
  const softAlpha = SOFT_TOKENS['primary-soft'][theme][1];
  const alphas = [...new Set([0.1, 0.15, softAlpha, 0.2])];
  const cases = alphas.flatMap((alpha) =>
    (['background', 'card'] as const).map((surface) => [alpha, surface] as const),
  );

  it.each(cases)('--primary-text sobre o verde a %s em --%s passa 4,5:1', (alpha, surface) => {
    const chip = composite(p.primary, alpha, p[surface]);
    expect(contrastRatio(p['primary-text'], chip)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('fundo do menu da IA (--sunken)', () => {
  it.each(THEMES)('fica atrás do fundo da tela no tema %s, e o cartão se destaca nele', (theme) => {
    const p = palettes[theme];
    // O menu se revela por trás da tela que encolhe: precisa ser mais fundo que ela.
    expect(contrastRatio(p.sunken, p.background)).toBeGreaterThan(1.05);
    // O cartão do Free (Al-H6c6) fica sobre esse fundo e não pode sumir nele.
    // Na prancha é o s1 (#1F1F1F) sobre #0C0C0C: ~1,19.
    expect(contrastRatio(p.card, p.sunken)).toBeGreaterThan(1.15);
  });
});

describe('verde da marca', () => {
  it('com texto branco não passa: é só superfície, nunca texto no claro', () => {
    expect(contrastRatio(palettes.light.primary, '#ffffff')).toBeLessThan(4.5);
    expect(palettes.light['primary-text']).not.toBe(palettes.light.primary);
  });

  it('é o mesmo verde nos dois temas', () => {
    expect(palettes.light.primary).toBe(palettes.dark.primary);
  });
});
