import { ConflictException, NotFoundException } from '@nestjs/common';
import { ExerciseService } from '../exercise.service';
import { searchableExercises } from '../helpers/exercise-access';
import type { PrismaService } from '../../common/prisma.service';

type MockPrisma = {
  exercise: {
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  sessionSet: { count: jest.Mock };
  groupMembership: { findMany: jest.Mock };
  groupExerciseGuide: { findMany: jest.Mock };
  favoriteExercise: { findMany: jest.Mock; count: jest.Mock };
};

const makePrisma = (): MockPrisma => ({
  exercise: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  sessionSet: { count: jest.fn() },
  // Sem comunidade: a busca de sempre. Os casos com comunidade estão no
  // teste de integração (`group-exercises.integration.spec.ts`).
  groupMembership: { findMany: jest.fn().mockResolvedValue([]) },
  groupExerciseGuide: { findMany: jest.fn().mockResolvedValue([]) },
  // Sem favoritos (#378): os casos com favorito estão em `plan-exercise-config.integration.spec.ts`.
  favoriteExercise: {
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
  },
});

const makeExercise = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 1,
  name: 'Bench Press',
  muscleGroup: 'chest',
  createdByUserId: null,
  ...overrides,
});

describe('ExerciseService', () => {
  let prisma: MockPrisma;
  let service: ExerciseService;
  const userId = 'user-A';

  beforeEach(() => {
    prisma = makePrisma();
    service = new ExerciseService(prisma as unknown as PrismaService);
  });

  describe('search', () => {
    it('applies the access filter so a user only sees public, own and community exercises', async () => {
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, { q: 'bench' });

      expect(prisma.exercise.findMany.mock.calls[0][0].where.AND).toContainEqual(
        searchableExercises(userId),
      );
    });

    it('busca sobre searchName normalizado, não sobre o nome cru', async () => {
      // Antes era `name: { contains, mode: insensitive }`, que não achava
      // "feijao" para "Feijão". Ver common/search-text.ts.
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, { q: 'Agachamento Búlgaro' });

      const where = prisma.exercise.findMany.mock.calls[0][0].where;
      expect(JSON.stringify(where)).not.toContain('"name"');
      expect(where.AND).toContainEqual({ searchName: { contains: 'agachamento bulgaro' } });
    });

    it('não corta no banco quando há termo — o corte é depois do ranqueamento', () => {
      // Cortar antes traria os N primeiros em ordem alfabética, e o melhor
      // resultado poderia ficar de fora.
      prisma.exercise.findMany.mockResolvedValue([]);
      return service.search(userId, { q: 'supino', limit: 5 }).then(() => {
        expect(prisma.exercise.findMany.mock.calls[0][0].take).toBeUndefined();
      });
    });

    it('ordena por relevância: o que começa com o termo vem antes do que só contém', async () => {
      prisma.exercise.findMany.mockResolvedValue([
        { id: 1, name: 'Arremesso Supino com Dois Braços' },
        { id: 2, name: 'Supino Reto com Barra' },
      ]);

      const result = await service.search(userId, { q: 'supino' });

      expect(result.map((e: { name: string }) => e.name)).toEqual([
        'Supino Reto com Barra',
        'Arremesso Supino com Dois Braços',
      ]);
    });

    it('filters by muscleGroup when provided', async () => {
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, { muscleGroup: 'cardio' });

      const where = prisma.exercise.findMany.mock.calls[0][0].where;
      expect(where.AND).toContainEqual({ muscleGroup: { in: ['cardio'] } });
    });

    it('caps limit at 50 even when a higher value is requested', async () => {
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, { limit: 9999 });

      expect(prisma.exercise.findMany.mock.calls[0][0].take).toBe(50);
    });

    it('defaults limit to 20 when not provided', async () => {
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, {});

      expect(prisma.exercise.findMany.mock.calls[0][0].take).toBe(20);
    });

    it('"Na minha academia" usa o equipamento próprio e o recorte por nome do item fino', async () => {
      prisma.groupMembership.findMany.mockResolvedValue([
        {
          groupId: 'g1',
          group: { name: 'Academia', equipment: ['smith'], customEquipment: ['Hack da casa'] },
        },
      ]);
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, { onlyMyGym: true });

      // A primeira chamada é a dos exercícios da comunidade; a busca é a última.
      const where = prisma.exercise.findMany.mock.calls.at(-1)[0].where;
      const filtro = where.AND[where.AND.length - 1];
      expect(filtro.OR).toContainEqual({
        equipment: {
          in: expect.arrayContaining(['peso corporal', 'Hack da casa', 'smith']),
          mode: 'insensitive',
        },
      });
      expect(filtro.OR).toContainEqual({
        equipment: 'máquina',
        OR: [{ searchName: { contains: 'smith' } }],
      });
    });
  });

  describe('get', () => {
    it('returns the exercise when accessible (public or owned)', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise());

      const result = await service.get(userId, 1);

      expect(result.id).toBe(1);
    });

    it('throws NotFoundException when exercise does not exist or is not accessible', async () => {
      prisma.exercise.findFirst.mockResolvedValue(null);

      await expect(service.get(userId, 999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('createCustom', () => {
    it('creates an exercise tagged with the user id', async () => {
      prisma.exercise.create.mockResolvedValue(makeExercise({ createdByUserId: userId }));

      await service.createCustom(userId, { name: 'Hex Bar DL', muscleGroup: 'back' });

      expect(prisma.exercise.create).toHaveBeenCalledWith({
        data: {
          name: 'Hex Bar DL',
          searchName: 'hex bar dl',
          muscleGroup: 'back',
          createdByUserId: userId,
        },
      });
    });

    it('translates Prisma P2002 (unique violation) into ConflictException', async () => {
      prisma.exercise.create.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.createCustom(userId, { name: 'Bench Press', muscleGroup: 'chest' }),
      ).rejects.toThrow(ConflictException);
    });

    it('re-throws unexpected errors unchanged', async () => {
      const boom = new Error('DB exploded');
      prisma.exercise.create.mockRejectedValue(boom);

      await expect(service.createCustom(userId, { name: 'X', muscleGroup: 'back' })).rejects.toBe(
        boom,
      );
    });
  });

  describe('updateCustom', () => {
    it('updates a custom exercise the user owns', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: userId }));
      prisma.exercise.update.mockResolvedValue(makeExercise({ name: 'New Name' }));

      await service.updateCustom(userId, 1, { name: 'New Name' });

      expect(prisma.exercise.update).toHaveBeenCalledWith({
        where: { id: 1 },
        // `searchName` acompanha o nome; sem isso a busca continuaria achando
        // o exercício pelo nome antigo.
        data: { name: 'New Name', searchName: 'new name' },
      });
    });

    it('throws NotFoundException when exercise does not exist', async () => {
      prisma.exercise.findFirst.mockResolvedValue(null);

      await expect(service.updateCustom(userId, 999, { name: 'X' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws NotFoundException when the exercise belongs to another user', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: 'user-B' }));

      await expect(service.updateCustom(userId, 1, { name: 'X' })).rejects.toThrow(
        NotFoundException,
      );
    });

    // Base é catálogo público: não há existência a esconder, e apontar o
    // clone_exercise evita o cliente insistir num caminho que nunca vai funcionar.
    it('throws ConflictException for a base (public) exercise — base é só-leitura', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: null }));

      await expect(service.updateCustom(userId, 1, { name: 'X' })).rejects.toThrow(
        ConflictException,
      );
      await expect(service.updateCustom(userId, 1, { name: 'X' })).rejects.toThrow(
        /clone_exercise/,
      );
      expect(prisma.exercise.update).not.toHaveBeenCalled();
    });

    it('fully edits the own custom exercise (enrichment fields)', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: userId }));
      prisma.exercise.update.mockResolvedValue(makeExercise({ createdByUserId: userId }));

      await service.updateCustom(userId, 1, {
        name: 'Supino reto',
        primaryMuscles: ['chest'],
        instructions: ['Deite no banco', 'Empurre a barra'],
      });

      expect(prisma.exercise.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          name: 'Supino reto',
          searchName: 'supino reto',
          primaryMuscles: ['chest'],
          instructions: ['Deite no banco', 'Empurre a barra'],
        },
      });
    });

    it('throws ConflictException when renaming to a name already in use', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: userId }));
      prisma.exercise.update.mockRejectedValue({ code: 'P2002' });

      await expect(service.updateCustom(userId, 1, { name: 'Dup' })).rejects.toThrow(
        ConflictException,
      );
      await expect(service.updateCustom(userId, 1, { name: 'Dup' })).rejects.toThrow(
        'Já existe um exercício seu com esse nome.',
      );
    });
  });

  describe('cloneForEdit', () => {
    it('creates an editable copy of a base exercise (owned by user, clonedFromId set)', async () => {
      prisma.exercise.findFirst
        .mockResolvedValueOnce(
          makeExercise({ id: 5, createdByUserId: null, primaryMuscles: ['chest'] }),
        ) // base
        .mockResolvedValueOnce(null); // sem cópia ainda
      prisma.exercise.create.mockResolvedValue(
        makeExercise({ id: 9, createdByUserId: userId, clonedFromId: 5 }),
      );

      await service.cloneForEdit(userId, 5, { name: 'Meu supino' });

      const arg = prisma.exercise.create.mock.calls[0][0];
      expect(arg.data).toMatchObject({
        createdByUserId: userId,
        clonedFromId: 5,
        name: 'Meu supino',
        primaryMuscles: ['chest'],
      });
      expect(arg.data.id).toBeUndefined();
    });

    it('a cópia de um exercício da comunidade é da pessoa, sem a marca da comunidade', async () => {
      prisma.exercise.findFirst
        .mockResolvedValueOnce(
          makeExercise({ id: 7, createdByUserId: null, groupOwned: true, groupId: 'g1' }),
        )
        .mockResolvedValueOnce(null);
      prisma.exercise.create.mockResolvedValue(makeExercise({ id: 10, createdByUserId: userId }));

      await service.cloneForEdit(userId, 7);

      const { data } = prisma.exercise.create.mock.calls[0][0];
      expect(data).toMatchObject({ createdByUserId: userId, clonedFromId: 7 });
      expect(data.groupOwned).toBeUndefined();
      expect(data.groupId).toBeUndefined();
    });

    it('returns the existing copy if the user already cloned that base', async () => {
      prisma.exercise.findFirst
        .mockResolvedValueOnce(makeExercise({ id: 5, createdByUserId: null })) // base
        .mockResolvedValueOnce(makeExercise({ id: 9, createdByUserId: userId, clonedFromId: 5 })); // cópia

      const result = await service.cloneForEdit(userId, 5);

      expect(result).toMatchObject({ id: 9 });
      expect(prisma.exercise.create).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the base does not exist / not visible', async () => {
      prisma.exercise.findFirst.mockResolvedValueOnce(null);

      await expect(service.cloneForEdit(userId, 999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('search shadowing', () => {
    it('hides base exercises the user has already cloned (relation filter)', async () => {
      prisma.exercise.findMany.mockResolvedValue([]);

      await service.search(userId, {});

      expect(prisma.exercise.findMany.mock.calls[0][0].where.AND).toContainEqual({
        NOT: { clones: { some: { createdByUserId: userId } } },
      });
    });
  });

  describe('deleteCustom', () => {
    it('deletes the exercise when the user owns it and no session sets reference it', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: userId }));
      prisma.sessionSet.count.mockResolvedValue(0);
      prisma.exercise.delete.mockResolvedValue({});

      await service.deleteCustom(userId, 1);

      expect(prisma.exercise.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    it('throws NotFoundException when exercise does not exist', async () => {
      prisma.exercise.findFirst.mockResolvedValue(null);

      await expect(service.deleteCustom(userId, 999)).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when the exercise belongs to another user', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: 'user-B' }));

      await expect(service.deleteCustom(userId, 1)).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException for a base (public) exercise — é compartilhado', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: null }));

      await expect(service.deleteCustom(userId, 1)).rejects.toThrow(ConflictException);
      expect(prisma.exercise.delete).not.toHaveBeenCalled();
    });

    it('throws ConflictException when session sets reference the exercise', async () => {
      prisma.exercise.findFirst.mockResolvedValue(makeExercise({ createdByUserId: userId }));
      prisma.sessionSet.count.mockResolvedValue(3);

      await expect(service.deleteCustom(userId, 1)).rejects.toThrow(ConflictException);
      await expect(service.deleteCustom(userId, 1)).rejects.toThrow(
        'Esse exercício já tem séries registradas e não pode ser apagado.',
      );
      expect(prisma.exercise.delete).not.toHaveBeenCalled();
    });
  });
});
