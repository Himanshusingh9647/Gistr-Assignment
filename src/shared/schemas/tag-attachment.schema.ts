import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { EntityType } from '../enums';

@Schema({ timestamps: true, collection: 'tag_attachments' })
export class TagAttachment extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Entity', required: true })
  entityId: Types.ObjectId;

  @Prop({ type: String, required: true, enum: EntityType })
  entityType: EntityType;

  @Prop({ type: Types.ObjectId, ref: 'Tag', required: true })
  tagId: Types.ObjectId;
}

export const TagAttachmentSchema =
  SchemaFactory.createForClass(TagAttachment);

// Unique compound index to prevent duplicate attachments (idempotency)
TagAttachmentSchema.index({ entityId: 1, tagId: 1 }, { unique: true });
// Performance indexes for analytics and lookups
TagAttachmentSchema.index({ tagId: 1, entityType: 1 });
TagAttachmentSchema.index({ entityId: 1, entityType: 1 });
TagAttachmentSchema.index({ createdAt: -1 });
