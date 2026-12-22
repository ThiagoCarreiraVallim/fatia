import { describe, expect, it } from 'vitest';
import { screenBars, screenBottomPadding, footerExtraSpace, footerLift } from '../bottom-space';

describe('screenBars', () => {
  it.each([false, true])(
    'Você mantém o espaço das barras atrás de Apagar conta (treino: %s)',
    (activeSession) => {
      const before = screenBars('you/index', false, { visible: true, activeSession });
      const behind = screenBars('you/index', true, { visible: false, activeSession });
      expect(behind).toEqual(before);
      expect(behind).toEqual({ hasBar: false, navVisible: true, workoutBar: activeSession });
      expect(screenBars('you/delete', true, { visible: false, activeSession })).toEqual({
        hasBar: true,
        navVisible: false,
        workoutBar: false,
      });
    },
  );
});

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

describe('footerLift', () => {
  it('desconta as barras que já ficam atrás do teclado e mantém o mesmo respiro', () => {
    expect(footerLift(320, 24, { navVisible: false, workoutBar: false })).toBe(296);
    expect(footerLift(320, 24, { navVisible: true, workoutBar: false })).toBe(214);
    expect(footerLift(320, 24, { navVisible: true, workoutBar: true })).toBe(148);
  });
  it('não desloca a ação sem teclado ou quando a janela já encolheu', () => {
    expect(footerLift(0, 24, { navVisible: true, workoutBar: false })).toBe(0);
    expect(footerLift(16, 24, { navVisible: false, workoutBar: false })).toBe(0);
  });
});
