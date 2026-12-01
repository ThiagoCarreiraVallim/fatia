import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsString, Matches, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { ClientIpThrottlerGuard, clientIp } from '../common/client-ip-throttler.guard';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { UserThrottlerGuard } from '../common/user-throttler.guard';
import { CommunityPageService } from './community-page.service';

class SlugParamDto {
  @IsString()
  @MaxLength(60)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9-]*[A-Za-z0-9]$/, { message: 'Comunidade não encontrada' })
  slug!: string;
}

/** Sem formato fechado aqui: token malformado responde `invalid`, igual ao desconhecido. */
class InviteParamDto {
  @IsString()
  @MaxLength(64)
  token!: string;
}

class PublicProfileDto {
  @IsBoolean()
  on!: boolean;
}

/**
 * Página pública da comunidade (`fat.ia.br/<slug>`) e tela do link de convite
 * (`/c/<token>`), #416. As rotas `public/` abrem sem login, com teto por IP;
 * a faixa da equipe e o "aparecer na página" pedem login, e o service confere
 * o papel na comunidade.
 */
@Controller()
export class CommunityPageController {
  constructor(private readonly page: CommunityPageService) {}

  @Get('public/communities/:slug')
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  // O ThrottlerModule não é APP_GUARD: sem o guard de rota, o @Throttle é inerte.
  @UseGuards(ClientIpThrottlerGuard)
  findPublic(@Param() p: SlugParamDto) {
    return this.page.findPublic(p.slug);
  }

  /** Sempre 204, conte ou não: a resposta não diz se a comunidade existe. */
  @Post('public/communities/:slug/visits')
  @Public()
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @UseGuards(ClientIpThrottlerGuard)
  async visit(@Param() p: SlugParamDto, @Req() req: Request): Promise<void> {
    await this.page.recordVisit(p.slug, clientIp(req), req.headers['user-agent'] ?? '');
  }

  /** O token é o segredo: teto por IP contra varredura. */
  @Get('public/invites/:token')
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @UseGuards(ClientIpThrottlerGuard)
  inviteState(@Param() p: InviteParamDto) {
    return this.page.inviteState(p.token);
  }

  @Get('community-pages/:slug/staff')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @UseGuards(UserThrottlerGuard)
  staff(@CurrentUser() user: CurrentUserPayload, @Param() p: SlugParamDto) {
    return this.page.staffView(user.id, p.slug);
  }

  @Put('community-pages/by-group/:groupId/public-profile')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @UseGuards(UserThrottlerGuard)
  setPublicProfile(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: PublicProfileDto,
  ) {
    return this.page.setPublicProfile(user.id, groupId, dto.on);
  }
}
