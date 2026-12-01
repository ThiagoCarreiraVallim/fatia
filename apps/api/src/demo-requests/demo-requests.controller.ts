import {
  Body,
  Controller,
  HttpCode,
  Injectable,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { NoFilesInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import type { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { DemoRequestsService, STUDENT_RANGES } from './demo-requests.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class DemoRequestDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  /** Um número de telefone como a pessoa escreve: só dígitos, espaço, parênteses, + e -, com 10 a 15 dígitos. */
  @Transform(trim)
  @IsString()
  @Matches(/^(?=(?:\D*\d){10,15}\D*$)[\d\s()+-]+$/, { message: 'WhatsApp com DDD, só números' })
  @MaxLength(25)
  whatsapp!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  gym!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  city!: string;

  @IsIn(STUDENT_RANGES)
  studentRange!: string;

  /** A caixa "aceito ser contatado sobre a demonstração": o navegador manda `on`. */
  @Equals('on')
  consent!: string;

  /** Campo-isca, escondido de quem usa o site: só robô preenche. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  website?: string;
}

/**
 * Teto por IP do pedido de demonstração. A API fica atrás do Traefik, que acrescenta o IP de quem
 * chamou no fim do `X-Forwarded-For`; o começo do cabeçalho é o que o cliente mandou e não vale.
 */
@Injectable()
export class DemoRequestThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Request): Promise<string> {
    const xff = req.headers['x-forwarded-for'];
    const hops = (Array.isArray(xff) ? xff.join(',') : (xff ?? '')).split(',').map((s) => s.trim());
    return Promise.resolve(hops.filter(Boolean).pop() ?? req.ip ?? 'anon');
  }
}

/**
 * Formulário de demonstração de /academias (#415). Público e sem login, por isso: o teto de 5
 * pedidos por hora por IP, o campo-isca e a validação de cada campo. O site manda o `FormData` do
 * kit da taste skill (multipart sem arquivo).
 */
@Controller('public/demo-requests')
export class DemoRequestsController {
  constructor(private readonly service: DemoRequestsService) {}

  @Post()
  @Public()
  @HttpCode(201)
  @UseInterceptors(NoFilesInterceptor())
  @Throttle({ default: { ttl: 3_600_000, limit: 5 } })
  // O ThrottlerModule não é APP_GUARD: sem o guard de rota, o @Throttle é inerte.
  @UseGuards(DemoRequestThrottlerGuard)
  async create(@Body() dto: DemoRequestDto): Promise<{ ok: true }> {
    // Robô: responde como sucesso para não ensinar a contornar a isca.
    if (dto.website) return { ok: true };
    await this.service.create({
      name: dto.name,
      whatsapp: dto.whatsapp,
      gym: dto.gym,
      city: dto.city,
      studentRange: dto.studentRange,
    });
    return { ok: true };
  }
}
