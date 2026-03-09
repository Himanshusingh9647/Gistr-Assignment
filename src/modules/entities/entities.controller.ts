import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { EntitiesService } from './entities.service';
import { CreateEntityDto, SearchEntitiesDto } from './dto';

@ApiTags('Entities')
@Controller('entities')
export class EntitiesController {
  constructor(private readonly entitiesService: EntitiesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new entity (Source, Snippet, or AIResponse)' })
  @ApiResponse({ status: 201, description: 'Entity created' })
  async create(@Body() dto: CreateEntityDto) {
    return this.entitiesService.create(dto);
  }

  @Get('search')
  @ApiOperation({
    summary: 'Search entities with tag filtering (AND/OR), pagination, and semantic expansion',
  })
  @ApiResponse({ status: 200, description: 'Paginated search results' })
  async search(@Query() query: SearchEntitiesDto): Promise<any> {
    return this.entitiesService.search(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an entity by ID' })
  async findById(@Param('id') id: string) {
    return this.entitiesService.findById(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete an entity' })
  async delete(@Param('id') id: string) {
    return this.entitiesService.softDelete(id);
  }
}
