import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { SelfOnly } from './decorators/require-group-action.decorator';
import { GroupRoleGuard } from './guards/group-role.guard';
import { InPersonSessionService } from './in-person-session.service';

/**
 * Sessão presencial, lado da aluna (#414, Pn-32b): ver o pedido, aceitar ou
 * recusar. `@SelfOnly`: o pedido é procurado com o `userId` de quem chama.
 */
@Controller('in-person-sessions')
@UseGuards(GroupRoleGuard)
export class InPersonSessionController {
  constructor(private readonly inPerson: InPersonSessionService) {}

  @Get('pending')
  @SelfOnly()
  pending(@CurrentUser() user: CurrentUserPayload) {
    return this.inPerson.pendingForStudent(user.id);
  }

  @Get(':id')
  @SelfOnly()
  get(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.inPerson.getForStudent(user.id, id);
  }

  @Post(':id/accept')
  @HttpCode(200)
  @SelfOnly()
  accept(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.inPerson.accept(user.id, id);
  }

  /** Recusar, ou revogar o aceite antes de a equipe salvar: o rascunho some. */
  @Post(':id/decline')
  @HttpCode(200)
  @SelfOnly()
  decline(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.inPerson.decline(user.id, id);
  }
}
