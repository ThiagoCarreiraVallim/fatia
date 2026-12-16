import { Prisma } from '@prisma/client';
import { serializeForModel, type SerializeOptions } from '../tool-result-sanitizer';

/** O passo único que tira campos internos do texto das tools (#572). */
const read = (tool: string, data: unknown, options: SerializeOptions = {}) =>
  JSON.parse(serializeForModel(tool, data, options)) as unknown;

describe('serializeForModel', () => {
  it('tira id de pessoa, timestamps técnicos e telemetria em qualquer nível', () => {
    const parsed = read('list_workout_plans', [
      {
        id: 'p1',
        userId: 'u1',
        updatedAt: new Date('2026-11-01T00:00:00Z'),
        createdAt: new Date('2026-11-01T00:00:00Z'),
        deletedAt: null,
        fromTemplateId: 't1',
        traceId: 'abc',
        exercises: [{ exerciseId: 7, exercise: { id: 7, searchName: 'x' } }],
      },
    ]);
    expect(parsed).toEqual([{ id: 'p1', exercises: [{ exerciseId: 7, exercise: { id: 7 } }] }]);
  });

  it('mantém a data que é dado da pessoa e o createdAt das tools em que ele é a data do registro', () => {
    const when = new Date('2026-11-16T09:00:00Z');
    expect(read('get_meal', { id: 'm1', eatenAt: when, createdAt: when })).toEqual({
      id: 'm1',
      eatenAt: '2026-11-16T09:00:00.000Z',
    });
    expect(read('list_group_posts', { posts: [{ id: 'po1', createdAt: when }] })).toEqual({
      posts: [{ id: 'po1', createdAt: '2026-11-16T09:00:00.000Z' }],
    });
  });

  describe('o dono de um registro vira booleano, nunca o id (revisão do #579)', () => {
    const exercise = (createdByUserId: string | null) => ({
      id: 7,
      name: 'Supino',
      createdByUserId,
    });

    it('`custom` diz se alguém criou (não é do catálogo base); `mine`, se foi quem pergunta', () => {
      const options = { ownerUserId: 'u1' };
      expect(read('search_exercise', [exercise(null)], options)).toEqual([
        { id: 7, name: 'Supino', custom: false, mine: false },
      ]);
      expect(read('search_exercise', [exercise('u1')], options)).toEqual([
        { id: 7, name: 'Supino', custom: true, mine: true },
      ]);
      // O exercício da comunidade, criado pela personal: não é da pessoa, não edita.
      expect(read('search_exercise', [exercise('u2')], options)).toEqual([
        { id: 7, name: 'Supino', custom: true, mine: false },
      ]);
    });

    it('vale no primeiro nível e aninhado, e sem o dono só sai `custom`', () => {
      expect(read('get_exercise_details', exercise('u1'), { ownerUserId: 'u1' })).toEqual({
        id: 7,
        name: 'Supino',
        custom: true,
        mine: true,
      });
      expect(read('get_workout_session', { sets: [{ exercise: exercise('u1') }] })).toEqual({
        sets: [{ exercise: { id: 7, name: 'Supino', custom: true } }],
      });
    });

    it('não sobrescreve um campo `mine` que o registro já tenha', () => {
      expect(
        read('get_food', { id: 1, createdByUserId: 'u2', mine: true }, { ownerUserId: 'u1' }),
      ).toEqual({ id: 1, mine: true, custom: true });
    });
  });

  it('a meta leva a data de início em qualquer tool que a devolva, pela forma do registro', () => {
    const goal = {
      id: 'g1',
      startValue: 78,
      targetValue: 70,
      status: 'active',
      createdAt: new Date('2026-09-01T12:00:00Z'),
    };
    for (const tool of ['create_goal', 'update_goal', 'complete_goal', 'mark_goal_done']) {
      expect(read(tool, goal)).toHaveProperty('createdAt', '2026-09-01T12:00:00.000Z');
    }
    // Um objeto qualquer, sem a forma de meta, continua sem o timestamp técnico.
    expect(read('create_goal', { id: 'x', createdAt: goal.createdAt })).toEqual({ id: 'x' });
  });

  it('datas que a pessoa pergunta ficam: quando bloqueou, quando a dica ou o modelo mudou', () => {
    const at = new Date('2026-11-10T12:00:00Z');
    expect(read('list_blocked_users', [{ id: 'b1', createdAt: at }])).toEqual([
      { id: 'b1', createdAt: '2026-11-10T12:00:00.000Z' },
    ]);
    for (const tool of ['list_group_tips', 'list_group_plans']) {
      expect(read(tool, [{ id: 't1', publishedAt: at, updatedAt: at }])).toEqual([
        {
          id: 't1',
          publishedAt: '2026-11-10T12:00:00.000Z',
          updatedAt: '2026-11-10T12:00:00.000Z',
        },
      ]);
    }
    // Em list_my_groups, "quando entrei" é o `joinedAt`; o `createdAt` é o da comunidade.
    expect(read('list_my_groups', [{ id: 'gr1', joinedAt: at, createdAt: at }])).toEqual([
      { id: 'gr1', joinedAt: '2026-11-10T12:00:00.000Z' },
    ]);
  });

  it('Decimal e Date saem como sempre saíram', () => {
    const text = serializeForModel('get_food', {
      kcal: new Prisma.Decimal('12.50'),
      at: new Date('2026-01-01T00:00:00Z'),
    });
    expect(text).toBe(JSON.stringify({ kcal: '12.5', at: '2026-01-01T00:00:00.000Z' }, null, 2));
  });

  it('o id da conta do get_me só vai a quem pede como dono; o de outra tool sempre fica', () => {
    const me = { id: 'u1', name: 'Ana', onboardingStep: null, pro: { id: 'x' } };
    expect(read('get_me', me)).toEqual({ name: 'Ana', pro: { id: 'x' } });
    expect(read('get_me', me, { revealOwnerId: true })).toEqual({
      id: 'u1',
      name: 'Ana',
      pro: { id: 'x' },
    });
    expect(read('get_goal', { id: 'g1', onboardingStep: 2 })).toEqual({
      id: 'g1',
      onboardingStep: 2,
    });
  });

  it('resultado escalar ou vazio não muda', () => {
    expect(serializeForModel('get_streak', 3)).toBe('3');
    expect(serializeForModel('get_streak', null)).toBe('null');
    expect(serializeForModel('get_streak', [])).toBe('[]');
  });
});
