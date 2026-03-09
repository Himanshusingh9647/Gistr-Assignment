import {
  IsOptional,
  IsEnum,
  IsArray,
  IsString,
  IsInt,
  Min,
  Max,
  IsIn,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { EntityType } from '../../../shared/enums';

export class SearchEntitiesDto {
  @ApiPropertyOptional({
    description: 'Comma-separated tag names to filter by',
    example: 'javascript,typescript',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',').map((t: string) => t.trim()) : value,
  )
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({
    enum: ['AND', 'OR'],
    default: 'OR',
    description: 'Tag matching mode',
  })
  @IsIn(['AND', 'OR'])
  @IsOptional()
  tagMode?: 'AND' | 'OR' = 'OR';

  @ApiPropertyOptional({ enum: EntityType, description: 'Filter by entity type' })
  @IsEnum(EntityType)
  @IsOptional()
  type?: EntityType;

  @ApiPropertyOptional({ description: 'Full-text search query' })
  @IsString()
  @IsOptional()
  q?: string;

  @ApiPropertyOptional({ default: 1, description: 'Page number' })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, description: 'Items per page' })
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  limit?: number = 20;

  @ApiPropertyOptional({
    description: 'Cursor ID for keyset pagination (use instead of page for high-performance)',
  })
  @IsString()
  @IsOptional()
  cursor?: string;

  @ApiPropertyOptional({
    description: 'Enable semantic tag expansion (finds related tags)',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  semantic?: boolean = false;
}
