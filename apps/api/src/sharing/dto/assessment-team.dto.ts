import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AssessmentPerformer, AssessmentSection } from '@fatia/db';
import { SubmitAssessmentDto } from '../../assessments/dto/assessment.dto';

/** Pessoas por pedido: o mesmo teto do envio em lote (#405). */
export const ASSESSMENT_REQUEST_MAX_PEOPLE = 50;

export class CustomMetricDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(15)
  unit!: string;
}

/** "Pedir avaliação" (Pn-17, Pn-17c). */
export class CreateAssessmentRequestDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ASSESSMENT_REQUEST_MAX_PEOPLE)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  membershipIds!: string[];

  @IsArray()
  @ArrayMaxSize(Object.values(AssessmentSection).length)
  @ArrayUnique()
  @IsEnum(AssessmentSection, { each: true })
  sections!: AssessmentSection[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => CustomMetricDto)
  customMetrics?: CustomMetricDto[];

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'O prazo deve estar no formato AAAA-MM-DD.' })
  dueOn!: string;

  /** A cada N dias depois de feita; ausente = única. */
  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(365)
  repeatEveryDays?: number;

  @IsEnum(AssessmentPerformer)
  performer!: AssessmentPerformer;
}

export class AssessmentRequestsQueryDto {
  /** Só os pedidos de uma pessoa (a aba Corpo da ficha). */
  @IsOptional()
  @IsUUID()
  membershipId?: string;
}

/** "Registrar junto" (Pn-05b): a avaliação, e o pedido que ela responde. */
export class TeamRecordAssessmentDto extends SubmitAssessmentDto {
  @IsOptional()
  @IsUUID()
  requestId?: string;
}
