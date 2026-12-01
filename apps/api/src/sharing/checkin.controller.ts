import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import { CheckinService } from './checkin.service';
import { RequireGroupAction, SelfOnly } from './decorators/require-group-action.decorator';
import { GroupRoleGuard } from './guards/group-role.guard';

export class CheckinDto {
  /** O token lido do QR da recepção. */
  @IsString() @MinLength(16) @MaxLength(1024) token!: string;
}

export class ManualCheckinDto {
  @IsUUID() membershipId!: string;
}

/**
 * Check-in por QR (#390, Al-S5 e Pn-20). A recepção (`checkin.manage`) abre o
 * QR, vê as visitas de hoje e registra à mão; o membro lê o QR e registra a
 * própria visita. Fora do MCP: o QR depende da câmera, e a recepção é
 * administração da comunidade.
 */
@Controller('groups/:groupId/checkin')
@UseGuards(GroupRoleGuard)
export class CheckinController {
  constructor(private readonly checkins: CheckinService) {}

  /** O QR de agora: vale 30 s; a tela pede outro antes de vencer. */
  @Get('qr')
  @RequireGroupAction('checkin.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  qr(@CurrentUser() user: CurrentUserPayload, @Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.checkins.qr(user.id, groupId);
  }

  @Get('reception')
  @RequireGroupAction('checkin.manage')
  reception(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.checkins.reception(user.id, groupId);
  }

  /** "Registrar" à mão, para quem está dentro da comunidade. */
  @Post('manual')
  @HttpCode(200)
  @RequireGroupAction('checkin.manage')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  manual(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: ManualCheckinDto,
  ) {
    return this.checkins.manual(user.id, groupId, dto.membershipId);
  }

  /**
   * A leitura do QR pelo membro. A própria visita: o service confere que quem
   * lê é membro ativo desta comunidade e que o token é dela, de agora. Teto
   * por pessoa: ler o QR em loop não abre caminho para adivinhar token.
   */
  @Post()
  @HttpCode(200)
  @SelfOnly()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  checkin(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CheckinDto,
  ) {
    return this.checkins.checkin(user.id, groupId, dto.token);
  }
}
