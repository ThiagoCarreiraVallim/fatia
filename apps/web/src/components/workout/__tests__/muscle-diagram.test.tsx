import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { figureViewBox, muscleFocusViewBox } from '@fatia/api-client';
import { MuscleDiagram } from '../muscle-diagram';

const views = (container: HTMLElement) =>
  [...container.querySelectorAll('object')].map((o) => ({
    data: o.getAttribute('data'),
    viewBox: o.getAttribute('data-view-box'),
  }));

/**
 * #542 (o #474 do app): a figura do exercício mostra o lado dos músculos
 * treinados e dá zoom neles, sempre com o SVG completo.
 */
describe('MuscleDiagram — lado e foco (#542)', () => {
  it('"auto" mostra as costas na remada e a frente no supino', () => {
    const { container: remada } = render(
      <MuscleDiagram primaryMuscles={['lats']} secondaryMuscles={['biceps']} view="auto" />,
    );
    expect(views(remada).map((v) => v.data)).toEqual(['/muscle-back.svg']);

    const { container: supino } = render(
      <MuscleDiagram primaryMuscles={['chest']} secondaryMuscles={['triceps']} view="auto" />,
    );
    expect(views(supino).map((v) => v.data)).toEqual(['/muscle-front.svg']);
  });

  it('com foco, o recorte fecha em volta dos músculos principais', () => {
    const { container } = render(<MuscleDiagram primaryMuscles={['lats']} view="auto" focus />);
    expect(views(container)).toEqual([
      { data: '/muscle-back.svg', viewBox: muscleFocusViewBox('back', ['lats']) },
    ]);
  });

  it('sem foco, o boneco inteiro no quadro comum', () => {
    const { container } = render(<MuscleDiagram primaryMuscles={['chest']} view="both" />);
    expect(views(container).map((v) => v.viewBox)).toEqual([
      figureViewBox('front'),
      figureViewBox('back'),
    ]);
  });
});
