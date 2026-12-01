import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { CheckinService } from './checkin.service';
import { SelfOnly } from './decorators/require-group-action.decorator';

/** As visitas à academia de quem está logado (#390), mais novas primeiro. */
@Controller('visits')
export class MyVisitsController {
  constructor(private readonly checkins: CheckinService) {}

  @Get()
  @SelfOnly()
  mine(@CurrentUser() user: CurrentUserPayload) {
    return this.checkins.mine(user.id, { limit: 60 });
  }
}
