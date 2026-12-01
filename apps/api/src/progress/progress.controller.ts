import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { WeightLogService } from './weight-log.service';
import { StepLogService } from './step-log.service';
import { WaterLogService } from './water-log.service';
import { ProgressService } from './progress.service';
import { DashboardService } from './dashboard.service';
import { ConsistencyService } from './consistency.service';
import { AchievementService } from './achievement.service';
import { CreateWeightLogDto, ListWeightLogsDto, UpdateWeightLogDto } from './dto/weight-log.dto';
import { CreateStepLogDto, ListStepLogsDto, UpdateStepLogDto } from './dto/step-log.dto';
import { ConsistencyQueryDto, WeekQueryDto } from './dto/consistency.dto';
import { CreateWaterLogDto, ListWaterLogsDto, UpdateWaterLogDto } from './dto/water-log.dto';
import { DemoReadable } from '../common/decorators/demo-readable.decorator';

@Controller()
export class ProgressController {
  constructor(
    private readonly weights: WeightLogService,
    private readonly steps: StepLogService,
    private readonly waters: WaterLogService,
    private readonly progress: ProgressService,
    private readonly dashboard: DashboardService,
    private readonly consistency: ConsistencyService,
    private readonly achievements: AchievementService,
  ) {}

  // -------- Weight logs --------
  @Post('weight-logs')
  createWeight(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateWeightLogDto) {
    return this.weights.create(dto, user.id, user.timezone);
  }

  @Get('weight-logs')
  listWeights(@CurrentUser() user: CurrentUserPayload, @Query() q: ListWeightLogsDto) {
    return this.weights.list(q, user.id);
  }

  @Patch('weight-logs/:id')
  updateWeight(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateWeightLogDto,
  ) {
    return this.weights.update(id, dto, user.id, user.timezone);
  }

  @Delete('weight-logs/:id')
  deleteWeight(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.weights.delete(id, user.id);
  }

  // -------- Step logs --------
  @Post('step-logs')
  createStep(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateStepLogDto) {
    return this.steps.create(dto, user.id, user.timezone);
  }

  @Get('step-logs')
  listSteps(@CurrentUser() user: CurrentUserPayload, @Query() q: ListStepLogsDto) {
    return this.steps.list(q, user.id);
  }

  @Get('step-logs/by-date/:date')
  stepsForDate(@CurrentUser() user: CurrentUserPayload, @Param('date') date: string) {
    return this.steps.getStepsForDate(date, user.id);
  }

  @Patch('step-logs/:id')
  updateStep(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateStepLogDto,
  ) {
    return this.steps.update(id, dto, user.id, user.timezone);
  }

  @Delete('step-logs/:id')
  deleteStep(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.steps.delete(id, user.id);
  }

  // -------- Water logs --------
  @Post('water-logs')
  createWater(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateWaterLogDto) {
    return this.waters.create(dto, user.id, user.timezone);
  }

  @Get('water-logs')
  listWater(@CurrentUser() user: CurrentUserPayload, @Query() q: ListWaterLogsDto) {
    return this.waters.list(q, user.id);
  }

  @Get('water-logs/by-date/:date')
  waterForDate(@CurrentUser() user: CurrentUserPayload, @Param('date') date: string) {
    return this.waters.getForDate(date, user.id);
  }

  @Patch('water-logs/:id')
  updateWater(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateWaterLogDto,
  ) {
    return this.waters.update(id, dto, user.id, user.timezone);
  }

  @Delete('water-logs/:id')
  deleteWater(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.waters.delete(id, user.id);
  }

  // -------- Progress queries --------
  @Get('progress/weight')
  weightProgress(
    @CurrentUser() user: CurrentUserPayload,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
  ) {
    return this.progress.weightProgress(days ?? 30, { userId: user.id, timezone: user.timezone });
  }

  @Get('progress/strength')
  strengthProgress(
    @CurrentUser() user: CurrentUserPayload,
    @Query('exerciseId', ParseIntPipe) exerciseId: number,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
    @Query('metric') metric?: 'max_weight' | 'estimated_1rm' | 'total_volume',
  ) {
    return this.progress.strengthProgress(exerciseId, days ?? 90, metric ?? 'max_weight', {
      userId: user.id,
      timezone: user.timezone,
    });
  }

  @Get('progress/cardio')
  cardioProgress(
    @CurrentUser() user: CurrentUserPayload,
    // Sem exercício, soma todo o cardio da sessão (Al-G6).
    @Query('exerciseId', new ParseIntPipe({ optional: true })) exerciseId: number | undefined,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
    @Query('metric') metric?: 'duration' | 'distance' | 'pace' | 'kcal',
  ) {
    return this.progress.cardioProgress(exerciseId, days ?? 90, metric ?? 'duration', {
      userId: user.id,
      timezone: user.timezone,
    });
  }

  @Get('progress/volume')
  volumeProgress(
    @CurrentUser() user: CurrentUserPayload,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
    @Query('muscleGroup') muscleGroup?: string,
  ) {
    return this.progress.volumeProgress(days ?? 90, muscleGroup, {
      userId: user.id,
      timezone: user.timezone,
    });
  }

  @Get('progress/steps')
  stepsProgress(
    @CurrentUser() user: CurrentUserPayload,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
  ) {
    return this.progress.stepsProgress(days ?? 30, {
      userId: user.id,
      timezone: user.timezone,
    });
  }

  @Get('progress/water')
  waterProgress(
    @CurrentUser() user: CurrentUserPayload,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
  ) {
    return this.progress.waterProgress(days ?? 30, {
      userId: user.id,
      timezone: user.timezone,
    });
  }

  // -------- Dashboard --------
  @Get('dashboard/today')
  @DemoReadable()
  today(@CurrentUser() user: CurrentUserPayload) {
    return this.dashboard.today({ userId: user.id, timezone: user.timezone });
  }

  /** "Sua semana" (#390, Al-S1): `?date=` escolhe a semana; a futura vira a atual. */
  @Get('dashboard/week')
  week(@CurrentUser() user: CurrentUserPayload, @Query() q: WeekQueryDto) {
    return this.dashboard.week({ userId: user.id, timezone: user.timezone }, undefined, q.date);
  }

  // -------- Engajamento --------
  @Get('streak')
  streak(@CurrentUser() user: CurrentUserPayload) {
    return this.consistency.streak({ userId: user.id, timezone: user.timezone });
  }

  /** Constância (Al-G12, #382): dias do período com as áreas cumpridas, sequência e recorde. */
  @Get('progress/consistency')
  consistencyReport(@CurrentUser() user: CurrentUserPayload, @Query() q: ConsistencyQueryDto) {
    return this.consistency.report(
      { userId: user.id, timezone: user.timezone },
      q.range ?? 'month',
    );
  }

  @Get('achievements')
  listAchievements(@CurrentUser() user: CurrentUserPayload) {
    return this.achievements.list(
      { userId: user.id, timezone: user.timezone },
      { withProgress: true },
    );
  }

  /**
   * Reavalia o catálogo e grava o que passou a valer. É `POST` porque escreve — desbloquear
   * dentro do `GET /dashboard/today` fazia uma leitura mudar o estado, e a tool MCP equivalente
   * ficava anotada como `readOnlyHint: true` enquanto criava linhas.
   *
   * Idempotente pelo `@@unique([userId, key])`: chamar de novo não duplica nem reescreve o
   * `unlockedAt` de quem já tinha, então o app pode chamar a cada abertura sem cuidado especial.
   */
  @Post('achievements/evaluate')
  refreshAchievements(@CurrentUser() user: CurrentUserPayload) {
    return this.achievements.evaluate({ userId: user.id, timezone: user.timezone });
  }
}
