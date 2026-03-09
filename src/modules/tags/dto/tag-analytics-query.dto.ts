import { IsOptional, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { EntityType } from '../../../shared/enums';

export class TagAnalyticsQueryDto {
  @ApiPropertyOptional({ description: 'Number of days to look back', default: 30 })
  @IsInt()
  @Min(1)
  @Max(365)
  @Type(() => Number)
  @IsOptional()
  days?: number = 30;

  @ApiPropertyOptional({ enum: EntityType, description: 'Filter by entity type' })
  @IsEnum(EntityType)
  @IsOptional()
  entityType?: EntityType;

  @ApiPropertyOptional({ description: 'Number of top tags to return', default: 20 })
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  limit?: number = 20;
}
