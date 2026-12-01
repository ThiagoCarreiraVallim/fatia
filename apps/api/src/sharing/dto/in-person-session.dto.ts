import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Começar a sessão presencial (#414): o plano da conta da aluna. */
export class StartInPersonSessionDto {
  @IsUUID()
  planId!: string;
}

/** Uma série do rascunho; a `key` do aparelho corrige a mesma série sem duplicar. */
export class InPersonSetDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,40}$/)
  key!: string;

  @IsInt()
  @Min(1)
  exerciseId!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  weightKg?: number | null;

  @IsInt()
  @Min(1)
  @Max(500)
  reps!: number;
}

/** "Salvar e enviar": a nota vira o comentário da equipe na sessão (Pn-35). */
export class FinishInPersonSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
