import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';
import { MAX_HABIT_RECIPIENTS } from '../group-habit.service';

export class GroupHabitParamDto {
  @IsUUID() groupId!: string;
  @IsUUID() id!: string;
}

/** Os ids são de associação nesta comunidade; o service amarra cada um ao vínculo. */
export class SendHabitDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_HABIT_RECIPIENTS)
  @IsUUID('all', { each: true })
  membershipIds!: string[];
}
