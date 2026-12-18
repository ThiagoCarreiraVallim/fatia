import { GetVolumeProgressTool } from '../../progress/mcp/get-volume-progress.tool';
import { ProgressService } from '../../progress/progress.service';
import { ExerciseService } from '../exercise.service';
import { CANONICAL_MUSCLE_GROUPS } from '../helpers/muscle-group';
import { ListExercisesByMuscleTool } from '../mcp/list-exercises-by-muscle.tool';
import { SearchExerciseTool } from '../mcp/search-exercise.tool';

/**
 * O banco guarda o grupo em português. As tools ofereciam os nomes em inglês, e quem seguia a
 * descrição recebia zero exercícios (achado no teste do plugin do ChatGPT, 12/2026).
 */
const ctx = { userId: 'user-a', timezone: 'America/Sao_Paulo' };

function exerciseService() {
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = {
    exercise: { findMany },
    favoriteExercise: { findMany: jest.fn().mockResolvedValue([]) },
    groupMembership: { findMany: jest.fn().mockResolvedValue([]) },
  };
  return { findMany, service: new ExerciseService(prisma as never) };
}

describe('muscle group filters reach the database in the stored language', () => {
  it('search_exercise', async () => {
    const { findMany, service } = exerciseService();
    await new SearchExerciseTool(service).execute({ muscleGroup: 'chest' }, ctx as never);
    expect(JSON.stringify(findMany.mock.calls[0][0].where)).toContain('"peito"');
  });

  it('list_exercises_by_muscle', async () => {
    const { findMany, service } = exerciseService();
    await new ListExercisesByMuscleTool(service).execute({ muscleGroup: 'legs' }, ctx as never);
    expect(JSON.stringify(findMany.mock.calls[0][0].where)).toContain('"pernas"');
  });

  it('get_volume_progress', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const progress = Object.create(ProgressService.prototype) as ProgressService;
    Object.assign(progress, { prisma: { sessionSet: { findMany } } });
    await new GetVolumeProgressTool(progress).execute(
      { days: 30, muscleGroup: 'back' },
      ctx as never,
    );
    expect(findMany.mock.calls[0][0].where.exercise.muscleGroup.in).toContain('costas');
  });

  it.each([SearchExerciseTool, ListExercisesByMuscleTool, GetVolumeProgressTool])(
    '%p lists the stored names to the model',
    (Tool) => {
      const { muscleGroup } = new Tool({} as never).inputSchema;
      for (const group of CANONICAL_MUSCLE_GROUPS) expect(muscleGroup.description).toContain(group);
    },
  );

  it('search_exercise says the names are in Portuguese', () => {
    expect(new SearchExerciseTool({} as never).inputSchema.q.description).toMatch(
      /Portuguese.*supino/,
    );
  });
});
