import { describe, expect, it } from 'vitest';
import { todayTileFace } from '../tile-class';

/**
 * #515: Peso e Sequência apareciam como dois topos de cartão vazios atrás de
 * Hábitos. A face deles mora dentro de um `Animated.View` em coluna; com
 * `basis-0` ali, a altura base da face é zero, a linha não tem altura e o
 * cartão seguinte cobre os quadrinhos.
 */
describe('todayTileFace', () => {
  it('não zera a altura dentro do invólucro em coluna', () => {
    expect(todayTileFace.split(' ')).not.toContain('basis-0');
  });

  it('cresce até a altura da linha, como o quadrinho vizinho', () => {
    expect(todayTileFace.split(' ')).toContain('flex-grow');
  });
});
