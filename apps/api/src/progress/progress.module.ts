import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
// `plannedToday` do dashboard vem do bloco de periodização (#145). O WorkoutModule
// não importa o ProgressModule, então não há ciclo.
import { WorkoutModule } from '../workout/workout.module';
import { HabitsModule } from '../habits/habits.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WeekSummaryJob } from './week-summary-job.service';
import { WeightLogService } from './weight-log.service';
import { StepLogService } from './step-log.service';
import { WaterLogService } from './water-log.service';
import { ProgressService } from './progress.service';
import { DashboardService } from './dashboard.service';
import { ConsistencyService } from './consistency.service';
import { AchievementService } from './achievement.service';
import { ProgressController } from './progress.controller';
import { LogWeightTool } from './mcp/log-weight.tool';
import { UpdateWeightLogTool } from './mcp/update-weight-log.tool';
import { DeleteWeightLogTool } from './mcp/delete-weight-log.tool';
import { ListWeightLogsTool } from './mcp/list-weight-logs.tool';
import { LogStepsTool } from './mcp/log-steps.tool';
import { UpdateStepLogTool } from './mcp/update-step-log.tool';
import { DeleteStepLogTool } from './mcp/delete-step-log.tool';
import { ListStepLogsTool } from './mcp/list-step-logs.tool';
import { GetStepsForDateTool } from './mcp/get-steps-for-date.tool';
import { GetStepsHistoryTool } from './mcp/get-steps-history.tool';
import { LogWaterTool } from './mcp/log-water.tool';
import { UpdateWaterLogTool } from './mcp/update-water-log.tool';
import { DeleteWaterLogTool } from './mcp/delete-water-log.tool';
import { ListWaterLogsTool } from './mcp/list-water-logs.tool';
import { GetWaterForDateTool } from './mcp/get-water-for-date.tool';
import { GetWaterHistoryTool } from './mcp/get-water-history.tool';
import { GetWaterProgressTool } from './mcp/get-water-progress.tool';
import { GetWeightProgressTool } from './mcp/get-weight-progress.tool';
import { GetStrengthProgressTool } from './mcp/get-strength-progress.tool';
import { GetCardioProgressTool } from './mcp/get-cardio-progress.tool';
import { GetVolumeProgressTool } from './mcp/get-volume-progress.tool';
import { GetStepsProgressTool } from './mcp/get-steps-progress.tool';
import { GetTodaySummaryTool } from './mcp/get-today-summary.tool';
import { GetWeekSummaryTool } from './mcp/get-week-summary.tool';
import { GetStreakTool } from './mcp/get-streak.tool';
import { GetConsistencyTool } from './mcp/get-consistency.tool';
import { ListAchievementsTool } from './mcp/list-achievements.tool';
import { RefreshAchievementsTool } from './mcp/refresh-achievements.tool';

@Module({
  imports: [CommonModule, WorkoutModule, HabitsModule, NotificationsModule],
  controllers: [ProgressController],
  providers: [
    WeightLogService,
    StepLogService,
    WaterLogService,
    ProgressService,
    DashboardService,
    WeekSummaryJob,
    ConsistencyService,
    AchievementService,
    LogWeightTool,
    UpdateWeightLogTool,
    DeleteWeightLogTool,
    ListWeightLogsTool,
    LogStepsTool,
    UpdateStepLogTool,
    DeleteStepLogTool,
    ListStepLogsTool,
    GetStepsForDateTool,
    GetStepsHistoryTool,
    LogWaterTool,
    UpdateWaterLogTool,
    DeleteWaterLogTool,
    ListWaterLogsTool,
    GetWaterForDateTool,
    GetWaterHistoryTool,
    GetWaterProgressTool,
    GetWeightProgressTool,
    GetStrengthProgressTool,
    GetCardioProgressTool,
    GetVolumeProgressTool,
    GetStepsProgressTool,
    GetTodaySummaryTool,
    GetWeekSummaryTool,
    GetStreakTool,
    GetConsistencyTool,
    ListAchievementsTool,
    RefreshAchievementsTool,
  ],
  exports: [
    WeightLogService,
    StepLogService,
    WaterLogService,
    ProgressService,
    DashboardService,
    ConsistencyService,
    AchievementService,
  ],
})
export class ProgressModule {}
