import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { HabitsController } from './habits.controller';
import { HabitService } from './habit.service';
import { CreateHabitTool } from './mcp/create-habit.tool';
import { DeleteHabitTool } from './mcp/delete-habit.tool';
import { ListHabitsTool } from './mcp/list-habits.tool';
import { LogHabitTool } from './mcp/log-habit.tool';
import { UpdateHabitTool } from './mcp/update-habit.tool';

/**
 * Hábitos da pessoa (#390). Não conhece comunidade: o envio da equipe e a
 * constância lida pela equipe moram em `sharing/` (`GroupHabitService`).
 */
@Module({
  imports: [CommonModule],
  controllers: [HabitsController],
  providers: [
    HabitService,
    ListHabitsTool,
    CreateHabitTool,
    UpdateHabitTool,
    DeleteHabitTool,
    LogHabitTool,
  ],
  exports: [HabitService],
})
export class HabitsModule {}
