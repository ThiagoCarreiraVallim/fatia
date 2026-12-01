import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MESSAGE = 'A data deve estar no formato AAAA-MM-DD.';

/**
 * As medidas da avaliação (#383), todas opcionais. O tipo e o formato ficam
 * aqui; a faixa de cada medida, com a mensagem em português, é conferida no
 * service pelo catálogo (`assessment-math.ts`), a mesma lista da comparação.
 */
export class AssessmentValuesDto {
  @IsOptional() @IsNumber() weightKg?: number | null;
  @IsOptional() @IsNumber() heightCm?: number | null;

  @IsOptional() @IsNumber() chestCm?: number | null;
  @IsOptional() @IsNumber() waistCm?: number | null;
  @IsOptional() @IsNumber() abdomenCm?: number | null;
  @IsOptional() @IsNumber() hipCm?: number | null;
  @IsOptional() @IsNumber() armCm?: number | null;
  @IsOptional() @IsNumber() thighCm?: number | null;
  @IsOptional() @IsNumber() calfCm?: number | null;

  @IsOptional() @IsNumber() skinfoldChestMm?: number | null;
  @IsOptional() @IsNumber() skinfoldMidaxillaryMm?: number | null;
  @IsOptional() @IsNumber() skinfoldTricepsMm?: number | null;
  @IsOptional() @IsNumber() skinfoldSubscapularMm?: number | null;
  @IsOptional() @IsNumber() skinfoldAbdominalMm?: number | null;
  @IsOptional() @IsNumber() skinfoldSuprailiacMm?: number | null;
  @IsOptional() @IsNumber() skinfoldThighMm?: number | null;

  @IsOptional() @IsNumber() bioFatPercent?: number | null;
  @IsOptional() @IsNumber() bioLeanMassKg?: number | null;
  @IsOptional() @IsNumber() bioWaterPercent?: number | null;
  @IsOptional() @IsNumber() bioVisceralFat?: number | null;
  @IsOptional() @IsNumber() bioBmrKcal?: number | null;

  @IsOptional() @IsNumber() jumpCm?: number | null;
  @IsOptional() @IsNumber() pushups?: number | null;
  @IsOptional() @IsNumber() plankSeconds?: number | null;
  @IsOptional() @IsNumber() restingHeartRate?: number | null;
  @IsOptional() @IsNumber() bloodPressureSys?: number | null;
  @IsOptional() @IsNumber() bloodPressureDia?: number | null;
}

export class CreateAssessmentDto extends AssessmentValuesDto {
  /** Dia da avaliação no fuso da pessoa; padrão hoje. */
  @IsOptional()
  @Matches(DAY, { message: DAY_MESSAGE })
  takenOn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class CustomValueDto {
  @IsUUID()
  metricId!: string;

  @IsNumber()
  value!: number;
}

/** "Enviar para a Helena" (Al-G3b): a avaliação e as métricas próprias do pedido. */
export class SubmitAssessmentDto extends CreateAssessmentDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CustomValueDto)
  custom?: CustomValueDto[];
}

export class CompareAssessmentsQueryDto {
  @IsUUID()
  a!: string;

  @IsUUID()
  b!: string;
}
