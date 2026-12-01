import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/**
 * Os corpos e as consultas da agenda (#397). Os limites de verdade (tamanhos,
 * faixas, https, datas que existem) ficam no service, que é também o que as
 * tools MCP chamam; aqui só barra o absurdo e o tipo errado.
 */

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export class AgendaRangeQueryDto {
  @IsOptional() @Matches(YMD) from?: string;
  @IsOptional() @Matches(YMD) to?: string;
  @IsOptional() @IsString() @MaxLength(80) modality?: string;
}

export class AgendaPreferencesDto {
  @IsOptional() @IsBoolean() showPhoto?: boolean;
  @IsOptional() @IsBoolean() remind1h?: boolean;
}

class OptionalText {
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(600) bookingUrl?: string | null;
  @IsOptional() @IsString() @MaxLength(200) hostName?: string | null;
}

export class ClassBodyDto extends OptionalText {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(100) modality?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) weekdays?: number[];
  @IsOptional() @IsInt() startMinute?: number;
  @IsOptional() @IsInt() durationMin?: number;
  @IsOptional() @IsString() @MaxLength(200) room?: string | null;
  @IsOptional() @Matches(YMD) activeFrom?: string;
  @IsOptional() @Matches(YMD) activeUntil?: string | null;
  @IsOptional() @IsBoolean() publish?: boolean;
  @IsOptional() @IsBoolean() postToFeed?: boolean;
}

export class EventBodyDto extends OptionalText {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(100) modality?: string | null;
  @IsOptional() @Matches(YMD) date?: string;
  @IsOptional() @IsInt() startMinute?: number;
  @IsOptional() @IsInt() durationMin?: number;
  @IsOptional() @IsString() @MaxLength(400) location?: string | null;
  @IsOptional() @IsBoolean() online?: boolean;
  @IsOptional() @IsString() @MaxLength(600) onlineUrl?: string | null;
  @IsOptional() @IsUUID() coverFileId?: string | null;
  @IsOptional() @IsBoolean() publish?: boolean;
  @IsOptional() @IsBoolean() postToFeed?: boolean;
}

export class OccurrencePatchDto {
  @IsOptional() @IsInt() startMinute?: number | null;
  @IsOptional() @IsInt() durationMin?: number | null;
  @IsOptional() @IsString() @MaxLength(200) hostName?: string | null;
  @IsOptional() @IsString() @MaxLength(200) room?: string | null;
}

class RescheduleDto {
  @Matches(YMD) date!: string;
  @IsInt() startMinute!: number;
}

export class CancelOccurrenceDto {
  @IsString() @MaxLength(600) reason!: string;
  @IsOptional() @IsIn(['one', 'all']) scope?: 'one' | 'all';
  @IsOptional() @ValidateNested() @Type(() => RescheduleDto) rescheduledTo?: RescheduleDto | null;
}
