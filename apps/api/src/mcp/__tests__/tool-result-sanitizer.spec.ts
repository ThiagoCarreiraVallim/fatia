import { Prisma } from '@prisma/client';
import { serializeForModel } from '../tool-result-sanitizer';

/** O passo único que tira campos internos do texto das tools (#572). */
const ler = (tool: string, data: unknown, reveal = false) =>
  JSON.parse(serializeForModel(tool, data, { revealOwnerId: reveal })) as unknown;

describe('serializeForModel', () => {
  it('tira id de pessoa, timestamps técnicos e telemetria em qualquer nível', () => {
    const lido = ler('list_workout_plans', [
      {
        id: 'p1',
        userId: 'u1',
        updatedAt: new Date('2026-11-01T00:00:00Z'),
        createdAt: new Date('2026-11-01T00:00:00Z'),
        deletedAt: null,
        fromTemplateId: 't1',
        traceId: 'abc',
        exercises: [{ exerciseId: 7, exercise: { id: 7, createdByUserId: 'u2', searchName: 'x' } }],
      },
    ]);
    expect(lido).toEqual([{ id: 'p1', exercises: [{ exerciseId: 7, exercise: { id: 7 } }] }]);
  });

  it('mantém a data que é dado da pessoa e o createdAt das tools em que ele é a data do registro', () => {
    const quando = new Date('2026-11-16T09:00:00Z');
    expect(ler('get_meal', { id: 'm1', eatenAt: quando, createdAt: quando })).toEqual({
      id: 'm1',
      eatenAt: '2026-11-16T09:00:00.000Z',
    });
    expect(ler('list_group_posts', { posts: [{ id: 'po1', createdAt: quando }] })).toEqual({
      posts: [{ id: 'po1', createdAt: '2026-11-16T09:00:00.000Z' }],
    });
  });

  it('Decimal e Date saem como sempre saíram', () => {
    const texto = serializeForModel('get_food', {
      kcal: new Prisma.Decimal('12.50'),
      at: new Date('2026-01-01T00:00:00Z'),
    });
    expect(texto).toBe(JSON.stringify({ kcal: '12.5', at: '2026-01-01T00:00:00.000Z' }, null, 2));
  });

  it('o id da conta do get_me só vai a quem pede como dono; o de outra tool sempre fica', () => {
    const eu = { id: 'u1', name: 'Ana', onboardingStep: null, pro: { id: 'x' } };
    expect(ler('get_me', eu)).toEqual({ name: 'Ana', pro: { id: 'x' } });
    expect(ler('get_me', eu, true)).toEqual({ id: 'u1', name: 'Ana', pro: { id: 'x' } });
    expect(ler('get_goal', { id: 'g1', onboardingStep: 2 })).toEqual({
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
