import { describe, expect, it } from 'vitest';
import { MOBILE_MANUAL_ITEMS, manualItemRoute } from '../ai-menu-items';

/**
 * O "Registrar manual" do menu "+" (Al-H6c5): com a #390 a grade volta a ter
 * 7 botões, e Hábito e Check-in abrem as telas deles.
 */
describe('MOBILE_MANUAL_ITEMS', () => {
  it('são os 7 da prancha, na ordem', () => {
    expect(MOBILE_MANUAL_ITEMS.map((i) => i.label)).toEqual([
      'Refeição',
      'Água',
      'Peso',
      'Passos',
      'Treino',
      'Hábito',
      'Check-in',
    ]);
  });
});

describe('manualItemRoute', () => {
  it('Hábito abre a lista e Check-in a câmera', () => {
    expect(manualItemRoute('habit')).toBe('/habits');
    expect(manualItemRoute('checkin')).toBe('/checkin');
  });

  it('os outros abrem folha ou o treino, sem rota', () => {
    for (const k of ['meal', 'water', 'weight', 'steps', 'workout'] as const) {
      expect(manualItemRoute(k)).toBeNull();
    }
  });
});
