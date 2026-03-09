import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Entity, EntitySchema, Tag, TagSchema, TagAttachment, TagAttachmentSchema } from './schemas';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Entity.name, schema: EntitySchema },
      { name: Tag.name, schema: TagSchema },
      { name: TagAttachment.name, schema: TagAttachmentSchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class SharedModule {}
