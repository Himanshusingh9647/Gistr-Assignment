import { IsString, IsEnum, IsMongoId } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { EntityType } from '../../../shared/enums';

export class DetachTagDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  @IsMongoId()
  entityId: string;

  @ApiProperty({ enum: EntityType, example: EntityType.SOURCE })
  @IsEnum(EntityType)
  entityType: EntityType;

  @ApiProperty({ example: 'JavaScript' })
  @IsString()
  tagName: string;
}
