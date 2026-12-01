import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { CONSISTENCY_RANGES, type ConsistencyRange } from '../helpers/consistency';

export class ConsistencyQueryDto {
  /** `month` (30 dias), `quarter` (90) ou `year` (365). Padrão: `month`. */
  @IsOptional()
  @IsIn(CONSISTENCY_RANGES)
  range?: ConsistencyRange;
}

/** A semana de \`date\` em "Sua semana" (#390). */
export class WeekQueryDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date deve ser YYYY-MM-DD' })
  date?: string;
}
