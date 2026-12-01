import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import {
  CreateHabitDto,
  HabitLogDto,
  HabitLogParamDto,
  HabitParamDto,
  UpdateHabitDto,
} from './habit.dto';
import { HabitService } from './habit.service';

const ctxOf = (u: CurrentUserPayload) => ({ userId: u.id, timezone: u.timezone });

/**
 * Hábitos de quem está logado (#390, Al-S2, S2b, S2c e S2d). Só o próprio: o
 * id de outra pessoa responde 404.
 */
@Controller('habits')
export class HabitsController {
  constructor(private readonly habits: HabitService) {}

  /** A lista do dia, com os mandados pela equipe esperando resposta. */
  @Get()
  async today(@CurrentUser() user: CurrentUserPayload) {
    const view = await this.habits.today(ctxOf(user));
    // Abrir a lista é "abriu" para a equipe. Só aqui: a leitura do MCP não marca.
    if (view.pending.length > 0) await this.habits.markPendingSeen(user.id);
    return view;
  }

  /** A biblioteca padrão (Al-S2b). */
  @Get('library')
  library() {
    return this.habits.library();
  }

  @Get(':id')
  get(@CurrentUser() user: CurrentUserPayload, @Param() p: HabitParamDto) {
    return this.habits.get(ctxOf(user), p.id);
  }

  @Post()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  create(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateHabitDto) {
    return this.habits.create(ctxOf(user), dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param() p: HabitParamDto,
    @Body() dto: UpdateHabitDto,
  ) {
    return this.habits.update(ctxOf(user), p.id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: CurrentUserPayload, @Param() p: HabitParamDto) {
    return this.habits.remove(ctxOf(user), p.id);
  }

  /** Marca o dia em um toque. `value: 0` desfaz. */
  @Put(':id/logs/:date')
  log(
    @CurrentUser() user: CurrentUserPayload,
    @Param() p: HabitLogParamDto,
    @Body() dto: HabitLogDto,
  ) {
    return this.habits.log(ctxOf(user), p.id, p.date, dto.value);
  }

  /** Aceita o hábito da equipe, com o ajuste da pessoa (Al-S2d). */
  @Post(':id/accept')
  @HttpCode(200)
  accept(
    @CurrentUser() user: CurrentUserPayload,
    @Param() p: HabitParamDto,
    @Body() dto: UpdateHabitDto,
  ) {
    return this.habits.accept(ctxOf(user), p.id, dto);
  }

  /** Recusa simples, sem motivo. */
  @Post(':id/decline')
  @HttpCode(200)
  decline(@CurrentUser() user: CurrentUserPayload, @Param() p: HabitParamDto) {
    return this.habits.decline(ctxOf(user), p.id);
  }
}
