import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { HabitFrequency, HabitKind } from '@fatia/db';
import { HABIT_NAME_MAX, HABIT_TARGET_MAX, HABIT_UNIT_MAX, HABIT_VALUE_MAX } from './habit-rules';

const KINDS = Object.values(HabitKind);
const FREQUENCIES = Object.values(HabitFrequency);

/**
 * Um hábito (#390). O formato fino (o que vale para cada tipo e frequência)
 * é conferido em `normalizeHabit`, que vale também para o MCP; aqui só os tipos.
 */
export class UpdateHabitDto {
  @IsOptional() @IsString() @MaxLength(HABIT_NAME_MAX * 4) name?: string;
  @IsOptional() @IsString() @MaxLength(32) emoji?: string | null;
  @IsOptional() @IsIn(KINDS) kind?: HabitKind;
  @IsOptional() @IsInt() @Min(1) @Max(HABIT_TARGET_MAX) target?: number | null;
  @IsOptional() @IsString() @MaxLength(HABIT_UNIT_MAX) unit?: string | null;
  @IsOptional() @IsIn(FREQUENCIES) frequency?: HabitFrequency;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];
  @IsOptional() @IsInt() @Min(1) @Max(7) timesPerWeek?: number | null;
  /** "hh:mm"; nulo tira o lembrete. */
  @IsOptional() @IsString() @MaxLength(5) reminderTime?: string | null;
}

export class CreateHabitDto {
  @IsString() @MaxLength(HABIT_NAME_MAX * 4) name!: string;
  @IsOptional() @IsString() @MaxLength(32) emoji?: string | null;
  @IsIn(KINDS) kind!: HabitKind;
  @IsOptional() @IsInt() @Min(1) @Max(HABIT_TARGET_MAX) target?: number | null;
  @IsOptional() @IsString() @MaxLength(HABIT_UNIT_MAX) unit?: string | null;
  @IsIn(FREQUENCIES) frequency!: HabitFrequency;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];
  @IsOptional() @IsInt() @Min(1) @Max(7) timesPerWeek?: number | null;
  @IsOptional() @IsString() @MaxLength(5) reminderTime?: string | null;
  /** O modelo da biblioteca padrão de onde veio. */
  @IsOptional() @IsString() @MaxLength(40) libraryKey?: string | null;
}

export class HabitParamDto {
  @IsUUID() id!: string;
}

export class HabitLogParamDto {
  @IsUUID() id!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date deve ser YYYY-MM-DD' }) date!: string;
}

export class HabitLogDto {
  /** Sim/não: 1 feito, 0 desfaz. Número e duração: o valor do dia. */
  @IsInt() @Min(0) @Max(HABIT_VALUE_MAX) value!: number;
}
