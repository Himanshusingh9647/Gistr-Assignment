import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Tag } from '../../shared/schemas/tag.schema';
import { TagAttachment } from '../../shared/schemas/tag-attachment.schema';
import { Entity } from '../../shared/schemas/entity.schema';
import { CreateTagDto, AttachTagDto, DetachTagDto, TagAnalyticsQueryDto } from './dto';

@Injectable()
export class TagsService {
  constructor(
    @InjectModel(Tag.name) private readonly tagModel: Model<Tag>,
    @InjectModel(TagAttachment.name)
    private readonly tagAttachmentModel: Model<TagAttachment>,
    @InjectModel(Entity.name) private readonly entityModel: Model<Entity>,
  ) {}

  private toObjectId(id: string, fieldName: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`${fieldName} must be a valid ObjectId`);
    }
    return new Types.ObjectId(id);
  }

  /**
   * Normalize a tag name: lowercase, trim, strip special characters.
   * Preserves namespace prefix if present (e.g., "lang:javascript").
   */
  normalizeName(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9:_-]/g, '');
  }

  /**
   * Create a tag with upsert semantics (idempotent).
   * If a tag with the same normalized name exists, return it.
   */
  async createTag(dto: CreateTagDto): Promise<Tag> {
    const normalizedName = this.normalizeName(
      dto.namespace ? `${dto.namespace}:${dto.name}` : dto.name,
    );

    const tag = await this.tagModel.findOneAndUpdate(
      { normalizedName },
      {
        $setOnInsert: {
          name: dto.name,
          normalizedName,
          namespace: dto.namespace || null,
          parentTagId: dto.parentTagId || null,
        },
        $addToSet: dto.synonyms?.length
          ? { synonyms: { $each: dto.synonyms } }
          : {},
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    return tag;
  }

  /**
   * Attach a tag to an entity. Idempotent — duplicate attachments are silently ignored
   * via a unique compound index on (entityId, tagId).
   */
  async attachTag(dto: AttachTagDto) {
    const entityObjectId = this.toObjectId(dto.entityId, 'entityId');

    // Verify entity exists
    const entity = await this.entityModel.findOne({
      _id: entityObjectId,
      isDeleted: false,
    });
    if (!entity) {
      throw new NotFoundException(`Entity ${dto.entityId} not found`);
    }

    // Upsert the tag (create if not exists)
    const normalizedName = this.normalizeName(dto.tagName);
    const tag = await this.tagModel.findOneAndUpdate(
      { normalizedName },
      {
        $setOnInsert: {
          name: dto.tagName,
          normalizedName,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    // Atomic insert with duplicate-key handling for idempotency
    try {
      const attachment = await this.tagAttachmentModel.findOneAndUpdate(
        {
          entityId: entityObjectId,
          tagId: tag._id as Types.ObjectId,
        },
        {
          $setOnInsert: {
            entityId: entityObjectId,
            entityType: dto.entityType,
            tagId: tag._id,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      return attachment;
    } catch (error: any) {
      if (error.code === 11000) {
        // Duplicate key — attachment already exists, return existing
        return this.tagAttachmentModel.findOne({
          entityId: entityObjectId,
          tagId: tag._id as Types.ObjectId,
        });
      }
      throw error;
    }
  }

  /**
   * Detach a tag from an entity.
   */
  async detachTag(dto: DetachTagDto): Promise<{ deleted: boolean }> {
    const entityObjectId = this.toObjectId(dto.entityId, 'entityId');

    const normalizedName = this.normalizeName(dto.tagName);
    const tag = await this.tagModel.findOne({ normalizedName });
    if (!tag) {
      throw new NotFoundException(`Tag "${dto.tagName}" not found`);
    }

    const result = await this.tagAttachmentModel.deleteOne({
      entityId: entityObjectId,
      tagId: tag._id,
    });

    return { deleted: result.deletedCount > 0 };
  }

  /**
   * Get all tags for a given entity.
   */
  async getTagsForEntity(entityId: string) {
    const entityObjectId = this.toObjectId(entityId, 'entityId');

    const attachments = await this.tagAttachmentModel
      .find({ entityId: entityObjectId })
      .lean();

    const tagIds = attachments.map((a) => a.tagId);
    return this.tagModel.find({ _id: { $in: tagIds }, isDeleted: false }).lean();
  }

  /**
   * Tag analytics: usage counts grouped by tag and entity type,
   * filtered by time window.
   */
  async getAnalytics(query: TagAnalyticsQueryDto) {
    const dateThreshold = new Date();
    dateThreshold.setDate(dateThreshold.getDate() - (query.days || 30));

    const matchStage: any = {
      createdAt: { $gte: dateThreshold },
    };
    if (query.entityType) {
      matchStage.entityType = query.entityType;
    }

    const results = await this.tagAttachmentModel.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { tagId: '$tagId', entityType: '$entityType' },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: query.limit || 20 },
      {
        $lookup: {
          from: 'tags',
          localField: '_id.tagId',
          foreignField: '_id',
          as: 'tag',
        },
      },
      { $unwind: '$tag' },
      {
        $project: {
          _id: 0,
          tagId: '$_id.tagId',
          tagName: '$tag.name',
          namespace: '$tag.namespace',
          entityType: '$_id.entityType',
          count: 1,
        },
      },
    ]);

    return results;
  }

  /**
   * List all tags with optional filtering.
   */
  async findAll(namespace?: string) {
    const filter: any = { isDeleted: false };
    if (namespace) {
      filter.namespace = namespace;
    }
    return this.tagModel.find(filter).sort({ name: 1 }).lean();
  }

  /**
   * Get a tag by ID.
   */
  async findById(id: string): Promise<Tag> {
    const tagId = this.toObjectId(id, 'id');

    const tag = await this.tagModel.findOne({
      _id: tagId,
      isDeleted: false,
    });
    if (!tag) {
      throw new NotFoundException(`Tag ${id} not found`);
    }
    return tag;
  }

  /**
   * Soft-delete a tag and asynchronously clean up attachments.
   */
  async softDeleteTag(id: string): Promise<{ deleted: boolean }> {
    const tagId = this.toObjectId(id, 'id');

    const result = await this.tagModel.findOneAndUpdate(
      { _id: tagId, isDeleted: false },
      { isDeleted: true },
    );
    if (!result) {
      throw new NotFoundException(`Tag ${id} not found`);
    }

    // Asynchronous cleanup: remove all attachments for this tag
    // In production, this would be delegated to a message queue / background job
    this.tagAttachmentModel
      .deleteMany({ tagId })
      .exec();

    return { deleted: true };
  }

  /**
   * Expand a search term to include related tags (taxonomy-based semantic search).
   * Finds tags matching the query via synonyms or parent-child relationships.
   */
  async expandTagSearch(searchTerm: string): Promise<Types.ObjectId[]> {
    const normalized = this.normalizeName(searchTerm);

    // Find direct match + matches via synonyms
    const directTags = await this.tagModel
      .find({
        isDeleted: false,
        $or: [
          { normalizedName: { $regex: normalized, $options: 'i' } },
          { synonyms: { $regex: normalized, $options: 'i' } },
        ],
      })
      .lean();

    const tagIds = directTags.map((t) => t._id as Types.ObjectId);

    // Expand to child tags (taxonomy traversal - 1 level)
    if (tagIds.length > 0) {
      const childTags = await this.tagModel
        .find({
          isDeleted: false,
          parentTagId: { $in: tagIds.map((id) => id.toString()) },
        })
        .lean();

      childTags.forEach((t) => tagIds.push(t._id as Types.ObjectId));
    }

    return tagIds;
  }
}
