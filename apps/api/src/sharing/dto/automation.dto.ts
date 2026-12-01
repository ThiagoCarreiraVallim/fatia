import { AutomationAction, AutomationTrigger } from '@fatia/db';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Regra de automação (#409). Os parâmetros são objetos soltos aqui e fechados
 * no service (`automation-rules.ts`): só as chaves de cada gatilho e ação.
 */
export class CreateAutomationDto {
  @IsOptional() @IsString() @MaxLength(400) name?: string | null;
  @IsIn(Object.values(AutomationTrigger)) trigger!: AutomationTrigger;
  @IsOptional() @IsObject() triggerParams?: Record<string, unknown>;
  @IsIn(Object.values(AutomationAction)) action!: AutomationAction;
  @IsOptional() @IsObject() actionParams?: Record<string, unknown>;
  @IsOptional() @IsBoolean() confirmSeatCost?: boolean;
}

export class UpdateAutomationDto {
  @IsOptional() @IsString() @MaxLength(400) name?: string | null;
  @IsOptional() @IsIn(Object.values(AutomationTrigger)) trigger?: AutomationTrigger;
  @IsOptional() @IsObject() triggerParams?: Record<string, unknown>;
  @IsOptional() @IsIn(Object.values(AutomationAction)) action?: AutomationAction;
  @IsOptional() @IsObject() actionParams?: Record<string, unknown>;
  @IsOptional() @IsBoolean() confirmSeatCost?: boolean;
}
