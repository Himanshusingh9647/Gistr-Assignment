import { IsString, IsOptional, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTagDto {
  @ApiProperty({ example: 'JavaScript', description: 'Tag display name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'lang', description: 'Tag namespace for categorization (e.g., lang, topic, tool)' })
  @IsString()
  @IsOptional()
  namespace?: string;

  @ApiPropertyOptional({ description: 'Parent tag ID for taxonomy hierarchy' })
  @IsString()
  @IsOptional()
  parentTagId?: string;

  @ApiPropertyOptional({ example: ['JS', 'ECMAScript'], description: 'Synonym names for semantic search' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  synonyms?: string[];
}
