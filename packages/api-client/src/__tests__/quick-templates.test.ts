import { describe, expect, it } from 'vitest';
import { QUICK_TEMPLATES, quickTemplateMuscles } from '../workout/quick-templates';

const byId = (id: string) => QUICK_TEMPLATES.find((t) => t.id === id)!;

describe('quickTemplateMuscles', () => {
  it('pinta os grupos do treino, sem repetir', () => {
    const push = quickTemplateMuscles(byId('push'));
    expect(push).toEqual(expect.arrayContaining(['chest', 'shoulders', 'triceps']));
    expect(push).not.toContain('quadriceps');
    expect(new Set(push).size).toBe(push.length);
  });

  it('cardio não tem músculo no desenho e fica de fora', () => {
    const hiit = quickTemplateMuscles(byId('hiit'));
    expect(hiit).toEqual(expect.arrayContaining(['abdominals', 'quadriceps']));
    expect(hiit).not.toContain('cardio');
  });

  it('todo treino rápido pinta ao menos um músculo', () => {
    for (const t of QUICK_TEMPLATES) expect(quickTemplateMuscles(t).length).toBeGreaterThan(0);
  });
});
