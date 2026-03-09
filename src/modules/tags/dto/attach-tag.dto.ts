import { IsString, IsEnum, IsMongoId } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { EntityType } from '../../../shared/enums';

export class AttachTagDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011', description: 'Entity ID to attach tag to' })
  @IsMongoId()
  entityId: string;

  @ApiProperty({ enum: EntityType, example: EntityType.SOURCE, description: 'Type of entity' })
  @IsEnum(EntityType)
  entityType: EntityType;

  @ApiProperty({ example: 'JavaScript', description: 'Tag name to attach (will be created if not exists)' })
  @IsString()
  tagName: string;
}
