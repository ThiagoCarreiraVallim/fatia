import { QuestionnaireRecurrence, QuestionType } from '@fatia/db';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/**
 * Os DTOs dos questionários (#391). Os limites de verdade (tamanhos, número de
 * perguntas e opções, tipo de cada resposta) ficam em `questionnaire-rules.ts`,
 * que o service e as tools MCP usam; aqui só barra o absurdo.
 */
export class QuestionDto {
  @IsEnum(QuestionType) type!: QuestionType;
  @IsString() @MaxLength(600) text!: string;
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  options?: string[];
  @IsOptional() @IsString() @MaxLength(100) minLabel?: string | null;
  @IsOptional() @IsString() @MaxLength(100) maxLabel?: string | null;
  @IsOptional() @IsString() @MaxLength(50) unit?: string | null;
  @IsOptional() @IsBoolean() alertOnYes?: boolean;
}

export class QuestionnaireDto {
  @IsOptional() @IsString() @MaxLength(400) title?: string;
  @IsOptional()
  @ValidateIf((o: QuestionnaireDto) => o.intro !== null)
  @IsString()
  @MaxLength(1200)
  intro?: string | null;
  @IsOptional() @IsEnum(QuestionnaireRecurrence) recurrence?: QuestionnaireRecurrence;
  @IsOptional()
  @ValidateIf((o: QuestionnaireDto) => o.linkedPlanId !== null)
  @IsUUID()
  linkedPlanId?: string | null;
  @IsOptional() @IsBoolean() visibleToAuthorOnly?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(30) dueDays?: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => QuestionDto)
  questions?: QuestionDto[];
}

/** `POST /groups/:groupId/questionnaires`: em branco, de um modelo ou já com as perguntas. */
export class CreateQuestionnaireDto extends QuestionnaireDto {
  @IsOptional() @IsString() @MaxLength(40) templateKey?: string;
}

export class SendQuestionnaireDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  membershipIds!: string[];
  @IsOptional() @IsInt() @Min(1) @Max(30) dueDays?: number;
}

export class QuestionnaireAnswersDto {
  @IsObject() answers!: Record<string, unknown>;
}

export class SubmitQuestionnaireDto {
  @IsOptional() @IsObject() answers?: Record<string, unknown>;
}

export class PostWorkoutAnswerDto {
  @IsUUID() questionnaireId!: string;
  @IsOptional() @IsObject() answers?: Record<string, unknown>;
  @IsOptional() @IsBoolean() skipped?: boolean;
}
