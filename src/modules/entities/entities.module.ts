import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { EntitiesController } from './entities.controller';
import { EntitiesService } from './entities.service';
import { TagsModule } from '../tags/tags.module';

@Module({
  imports: [SharedModule, TagsModule],
  controllers: [EntitiesController],
  providers: [EntitiesService],
  exports: [EntitiesService],
})
export class EntitiesModule {}
