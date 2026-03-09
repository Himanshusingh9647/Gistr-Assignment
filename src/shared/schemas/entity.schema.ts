import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { EntityType } from '../enums';

@Schema({ timestamps: true, collection: 'entities' })
export class Entity extends Document {
  @Prop({ type: String, required: true, enum: EntityType })
  type: EntityType;

  @Prop({ required: true })
  title: string;

  @Prop()
  content: string;

  @Prop({ type: Object })
  metadata: Record<string, any>;

  @Prop({ default: false })
  isDeleted: boolean;

  @Prop()
  deletedAt: Date;
}

export const EntitySchema = SchemaFactory.createForClass(Entity);

EntitySchema.index({ type: 1 });
EntitySchema.index({ isDeleted: 1 });
EntitySchema.index({ title: 'text', content: 'text' });
