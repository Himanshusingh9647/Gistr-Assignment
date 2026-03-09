import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Entity } from '../../shared/schemas/entity.schema';
import { Tag } from '../../shared/schemas/tag.schema';
import { TagAttachment } from '../../shared/schemas/tag-attachment.schema';
import { CreateEntityDto, SearchEntitiesDto } from './dto';
import { TagsService } from '../tags/tags.service';

@Injectable()
export class EntitiesService {
  constructor(
    @InjectModel(Entity.name) private readonly entityModel: Model<Entity>,
    @InjectModel(Tag.name) private readonly tagModel: Model<Tag>,
    @InjectModel(TagAttachment.name)
    private readonly tagAttachmentModel: Model<TagAttachment>,
    private readonly tagsService: TagsService,
  ) {}

  private toObjectId(id: string, fieldName: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`${fieldName} must be a valid ObjectId`);
    }
    return new Types.ObjectId(id);
  }

  async create(dto: CreateEntityDto): Promise<Entity> {
    return this.entityModel.create(dto);
  }

  async findById(id: string): Promise<Entity> {
    const entityId = this.toObjectId(id, 'id');

    const entity = await this.entityModel.findOne({
      _id: entityId,
      isDeleted: false,
    });
    if (!entity) {
      throw new NotFoundException(`Entity ${id} not found`);
    }
    return entity;
  }

  /**
   * Search entities with AND/OR tag filtering, full-text search,
   * offset pagination, and keyset pagination support.
   */
  async search(query: SearchEntitiesDto): Promise<{
    data: any[];
    total: number;
    page: number;
    limit: number;
    nextCursor?: string | null;
  }> {
    const limit = query.limit || 20;
    const page = query.page || 1;
    let entityIds: Types.ObjectId[] | null = null;

    // Tag-based filtering
    if (query.tags?.length) {
      let tagIds: Types.ObjectId[];

      if (query.semantic) {
        // Expand each tag to include related tags
        const expanded = await Promise.all(
          query.tags.map((t) => this.tagsService.expandTagSearch(t)),
        );
        tagIds = expanded.flat();
      } else {
        // Direct normalized name lookup
        const normalizedNames = query.tags.map((t) =>
          this.tagsService.normalizeName(t),
        );
        const tags = await this.tagModel
          .find({ normalizedName: { $in: normalizedNames }, isDeleted: false })
          .lean();
        tagIds = tags.map((t) => t._id as Types.ObjectId);
      }

      if (tagIds.length === 0) {
        return { data: [], total: 0, page, limit };
      }

      if (query.tagMode === 'AND') {
        // AND mode: entity must have ALL specified tags
        // Group by entityId and count matching tags
        const pipeline = await this.tagAttachmentModel.aggregate([
          { $match: { tagId: { $in: tagIds } } },
          { $group: { _id: '$entityId', matchedTags: { $addToSet: '$tagId' } } },
          {
            $match: {
              $expr: {
                $gte: [{ $size: '$matchedTags' }, query.tags.length],
              },
            },
          },
          { $project: { _id: 1 } },
        ]);
        entityIds = pipeline.map((r) => r._id);
      } else {
        // OR mode: entity must have ANY of the specified tags
        const attachments = await this.tagAttachmentModel
          .find({ tagId: { $in: tagIds } })
          .distinct('entityId');
        entityIds = attachments as unknown as Types.ObjectId[];
      }

      if (entityIds.length === 0) {
        return { data: [], total: 0, page, limit };
      }
    }

    // Build entity query
    const filter: any = { isDeleted: false };

    if (entityIds) {
      filter._id = { $in: entityIds };
    }

    if (query.type) {
      filter.type = query.type;
    }

    if (query.q) {
      filter.$text = { $search: query.q };
    }

    // Keyset pagination (cursor-based)
    if (query.cursor) {
      const cursorId = this.toObjectId(query.cursor, 'cursor');
      filter._id = {
        ...(filter._id || {}),
        $lt: cursorId,
      };
    }

    const total = await this.entityModel.countDocuments(filter);

    let findQuery = this.entityModel
      .find(filter)
      .sort({ _id: -1 })
      .limit(limit);

    // Offset pagination fallback
    if (!query.cursor && query.page && query.page > 1) {
      findQuery = findQuery.skip((query.page - 1) * limit);
    }

    const data = await findQuery.lean();

    // Enrich with tags
    const enriched = await Promise.all(
      data.map(async (entity) => {
        const tags = await this.tagsService.getTagsForEntity(
          (entity._id as Types.ObjectId).toString(),
        );
        return {
          ...entity,
          tags: tags.map((t) => ({
            id: t._id,
            name: t.name,
            namespace: t.namespace,
          })),
        };
      }),
    );

    const nextCursor =
      data.length === limit
        ? (data[data.length - 1]._id as Types.ObjectId).toString()
        : null;

    return {
      data: enriched,
      total,
      page,
      limit,
      nextCursor,
    };
  }

  /**
   * Soft-delete an entity.
   * Tag attachments are cleaned up asynchronously.
   */
  async softDelete(id: string): Promise<{ deleted: boolean }> {
    const entityId = this.toObjectId(id, 'id');

    const result = await this.entityModel.findOneAndUpdate(
      { _id: entityId, isDeleted: false },
      { isDeleted: true, deletedAt: new Date() },
    );
    if (!result) {
      throw new NotFoundException(`Entity ${id} not found`);
    }

    // Async cleanup of tag attachments (in production: use message queue)
    this.tagAttachmentModel
      .deleteMany({ entityId })
      .exec();

    return { deleted: true };
  }
}
