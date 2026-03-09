import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true, collection: 'tags' })
export class Tag extends Document {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  normalizedName: string;

  @Prop()
  namespace: string;

  @Prop({ type: String })
  parentTagId: string;

  @Prop({ type: [String], default: [] })
  synonyms: string[];

  @Prop({ default: false })
  isDeleted: boolean;
}

export const TagSchema = SchemaFactory.createForClass(Tag);

TagSchema.index({ normalizedName: 1 }, { unique: true });
TagSchema.index({ namespace: 1 });
TagSchema.index({ parentTagId: 1 });
