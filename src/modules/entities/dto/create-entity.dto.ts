import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EntityType } from '../../../shared/enums';

export class CreateEntityDto {
  @ApiProperty({ enum: EntityType, example: EntityType.SOURCE })
  @IsEnum(EntityType)
  type: EntityType;

  @ApiProperty({ example: 'My JavaScript Notes' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ example: 'Content of the entity...' })
  @IsString()
  @IsOptional()
  content?: string;

  @ApiPropertyOptional({ description: 'Arbitrary metadata object' })
  @IsOptional()
  metadata?: Record<string, any>;
}
