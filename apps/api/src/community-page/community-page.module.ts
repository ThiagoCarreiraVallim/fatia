import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { CommunityPageController } from './community-page.controller';
import { CommunityPageService } from './community-page.service';

/** Página pública da comunidade e estado do link de convite (#416). */
@Module({
  imports: [StorageModule],
  controllers: [CommunityPageController],
  providers: [CommunityPageService],
})
export class CommunityPageModule {}
