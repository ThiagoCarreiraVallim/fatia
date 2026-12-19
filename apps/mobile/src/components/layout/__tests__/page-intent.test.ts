import { describe, expect, it } from 'vitest';
import { duration } from '@fatia/design';
import { acceptPagePress } from '../page-intent';

describe('toque de navegação', () => {
  it('responde de imediato e não entra duas vezes durante a transição', () => {
    expect(acceptPagePress(null, 0)).toBe(true);
    expect(acceptPagePress(0, 85)).toBe(false);
    expect(acceptPagePress(0, duration.base)).toBe(true);
  });

  it('não deixa o botão preso se o relógio recomeçar', () => {
    expect(acceptPagePress(4200, 20)).toBe(true);
  });
});
