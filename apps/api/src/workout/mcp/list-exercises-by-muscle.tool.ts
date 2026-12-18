import { Injectable } from '@nestjs/common';
import {
  McpTool,
  type McpToolContext,
  type McpToolDef,
} from '../../common/decorators/tool.decorator';
import { ExerciseService } from '../exercise.service';
import { MUSCLE_GROUP_FILTER_HINT, muscleGroupSchema } from '../helpers/muscle-group';

@Injectable()
@McpTool()
export class ListExercisesByMuscleTool implements McpToolDef {
  constructor(private readonly exercises: ExerciseService) {}

  readonly name = 'list_exercises_by_muscle';

  readonly title = 'Listar exercícios por músculo';

  readonly annotations = { readOnlyHint: true, destructiveHint: false, confirmableHint: false };

  readonly hostedInference = false;
  readonly card = 'report' as const;
  readonly description = 'Lists all exercises for a given muscle group.';
  readonly inputSchema = {
    muscleGroup: muscleGroupSchema.describe(`Muscle group: ${MUSCLE_GROUP_FILTER_HINT}`),
  } as const;

  execute({ muscleGroup }: { muscleGroup: string }, { userId }: McpToolContext) {
    return this.exercises.listByMuscle(userId, muscleGroup);
  }
}
