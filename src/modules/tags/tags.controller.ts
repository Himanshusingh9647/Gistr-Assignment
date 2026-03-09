import {
  Controller,
  Post,
  Delete,
  Get,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { TagsService } from './tags.service';
import {
  CreateTagDto,
  AttachTagDto,
  DetachTagDto,
  TagAnalyticsQueryDto,
} from './dto';

@ApiTags('Tags')
@Controller('tags')
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new tag (idempotent)' })
  @ApiResponse({ status: 201, description: 'Tag created or already exists' })
  async createTag(@Body() dto: CreateTagDto) {
    return this.tagsService.createTag(dto);
  }

  @Post('attach')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Attach a tag to an entity (idempotent)' })
  @ApiResponse({ status: 200, description: 'Tag attached successfully' })
  async attachTag(@Body() dto: AttachTagDto) {
    return this.tagsService.attachTag(dto);
  }

  @Delete('detach')
  @ApiOperation({ summary: 'Detach a tag from an entity' })
  @ApiResponse({ status: 200, description: 'Tag detached' })
  async detachTag(@Body() dto: DetachTagDto) {
    return this.tagsService.detachTag(dto);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get tag usage analytics' })
  @ApiResponse({ status: 200, description: 'Tag analytics data' })
  async getAnalytics(@Query() query: TagAnalyticsQueryDto) {
    return this.tagsService.getAnalytics(query);
  }

  @Get()
  @ApiOperation({ summary: 'List all tags' })
  @ApiQuery({ name: 'namespace', required: false })
  async findAll(@Query('namespace') namespace?: string) {
    return this.tagsService.findAll(namespace);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a tag by ID' })
  async findById(@Param('id') id: string) {
    return this.tagsService.findById(id);
  }

  @Get('entity/:entityId')
  @ApiOperation({ summary: 'Get all tags for an entity' })
  async getTagsForEntity(@Param('entityId') entityId: string) {
    return this.tagsService.getTagsForEntity(entityId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete a tag' })
  async deleteTag(@Param('id') id: string) {
    return this.tagsService.softDeleteTag(id);
  }
}
