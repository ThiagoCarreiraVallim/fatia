import { describe, expect, it } from 'vitest';
import { screenBottomPadding, footerExtraSpace } from '../bottom-space';

/**
 * O respiro embaixo das telas (#369): a barra flutua 22 px acima da área
 * segura e tem 68; com a barra "treino em andamento", mais 56 + 10. Sem isso o
 * último item da tela fica atrás das barras.
 */
describe('screenBottomPadding', () => {
  it('com a barra de baixo: área segura + 22 + 68 + respiro de 32', () => {
    expect(screenBottomPadding({ safeBottom: 0, navVisible: true, workoutBar: false })).toBe(122);
    expect(screenBottomPadding({ safeBottom: 34, navVisible: true, workoutBar: false })).toBe(156);
  });

  it('com o treino em andamento, soma a barra dele (56) e o vão (10)', () => {
    expect(screenBottomPadding({ safeBottom: 0, navVisible: true, workoutBar: true })).toBe(188);
  });

  it('em tarefa de foco (sem barra), só a área segura e o respiro', () => {
    expect(screenBottomPadding({ safeBottom: 20, navVisible: false, workoutBar: true })).toBe(36);
  });
});

describe('footerExtraSpace', () => {
  it('já reserva uma ação e inclui a segunda só depois de medir', () => {
    expect(footerExtraSpace(0)).toBe(0);
    expect(footerExtraSpace(52)).toBe(0);
    expect(footerExtraSpace(52 + 8 + 44)).toBe(48);
    expect(footerExtraSpace(136)).toBe(80);
  });
});
