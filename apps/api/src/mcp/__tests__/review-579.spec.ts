import { serializeForModel } from '../tool-result-sanitizer';

/**
 * Revisão adversarial do #579 (#572): o que o sanitizador apaga por nome de campo e que o
 * modelo ainda precisa.
 */

const exercise = (id: number, name: string, createdByUserId: string | null) => ({
  id,
  name,
  searchName: name.toLowerCase(),
  muscleGroup: 'peito',
  primaryMuscles: ['chest'],
  secondaryMuscles: ['triceps'],
  equipment: 'barra',
  level: 'intermediate',
  mechanic: 'compound',
  instructions: [],
  youtubeVideoId: null,
  youtubeVideoIdPt: null,
  createdByUserId,
  clonedFromId: null,
  groupOwned: false,
  groupId: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  communityName: null,
  favorite: false,
});

/** O que sobra para o modelo, sem o que naturalmente difere entre dois exercícios. */
function signals(text: string): unknown[] {
  return (JSON.parse(text) as Array<Record<string, unknown>>).map(
    ({ id: _id, name: _name, ...rest }) => rest,
  );
}

describe('review #579', () => {
  it('o modelo ainda distingue exercício próprio (editável) de exercício do catálogo base', () => {
    // `update_custom_exercise` e `delete_custom_exercise` só aceitam os próprios; o base pede
    // `clone_exercise`. Antes o modelo via `createdByUserId: null` x `"<id>"`. Não há
    // `list_custom_exercises`: "quais exercícios eu criei?" só se responde por esse sinal.
    const text = serializeForModel('search_exercise', [
      exercise(7, 'Supino reto', null),
      exercise(9001, 'Supino do Thi', 'u1'),
    ]);
    const [base, custom] = signals(text);
    expect(custom).not.toEqual(base);
  });

  it('get_goals_overview leva a data de início da meta, como list_goals e get_goal', () => {
    const goal = {
      id: 'g1',
      title: 'Chegar a 70 kg',
      startValue: 78,
      targetValue: 70,
      status: 'active',
      createdAt: new Date('2026-09-01T12:00:00Z'),
    };
    const fromList = JSON.parse(serializeForModel('list_goals', [goal])) as Array<
      Record<string, unknown>
    >;
    expect(fromList[0]).toHaveProperty('createdAt');

    const overview = JSON.parse(
      serializeForModel('get_goals_overview', { goals: [goal], recentAchievements: [] }),
    ) as { goals: Array<Record<string, unknown>> };
    expect(overview.goals[0]).toHaveProperty('createdAt', '2026-09-01T12:00:00.000Z');
  });
});
