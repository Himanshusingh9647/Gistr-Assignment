# Gistr — Polymorphic Tagging System

A NestJS backend implementing a **polymorphic tagging system** for knowledge management. Designed for extensibility, scale, and correctness under concurrency.

## Architecture Overview

### The Polymorphic Approach

Instead of embedding tags inside each entity collection, Gistr uses a **centralized bridge table pattern**:

```
┌─────────────┐       ┌──────────────────┐       ┌──────────┐
│   Entities   │◄──────│  TagAttachments   │──────►│   Tags   │
│              │       │  (Bridge Table)   │       │          │
│ - type       │       │ - entityId        │       │ - name   │
│ - title      │       │ - entityType      │       │ - norm.  │
│ - content    │       │ - tagId           │       │ - ns     │
│ - metadata   │       │ - createdAt       │       │ - parent │
└─────────────┘       └──────────────────┘       └──────────┘
```

**Why this works:** To support a new entity type (e.g., `Collection`), you simply pass `entityType: 'Collection'` — **no schema migrations required**. The `EntityType` enum is the only code-level addition needed.

### Project Structure

```
src/
  modules/
    tags/               # Tag CRUD, attach/detach, normalization, analytics
      dto/              # Validated DTOs for all tag operations
      tags.service.ts   # Core tag business logic
      tags.controller.ts
      tags.module.ts
    entities/           # Entity CRUD, polymorphic search
      dto/              # Search DTOs with AND/OR, pagination
      entities.service.ts
      entities.controller.ts
      entities.module.ts
  shared/
    schemas/            # Mongoose schemas (Entity, Tag, TagAttachment)
    enums/              # EntityType enum
    shared.module.ts    # Shared MongooseModule.forFeature
  common/
    interceptors/       # Uniform response formatting
    filters/            # Global exception handling
```

---

## Key Design Decisions

### 1. Concurrency & Idempotency

All critical operations use **atomic MongoDB operations** to prevent race conditions:

- **Tag Creation**: `findOneAndUpdate` with `upsert: true` — two simultaneous requests creating the same tag will not produce duplicates.
- **Tag Attachment**: Uses `findOneAndUpdate` with `upsert: true` plus a **unique compound index** on `(entityId, tagId)`. Even under high concurrency, duplicate tag-entity links are impossible.
- **Duplicate Key Handling**: The `attachTag` method catches MongoDB error code `11000` (duplicate key) and returns the existing attachment instead of throwing.

### 2. Tag Normalization & Explosion Prevention

**Normalization Pipeline:**
```
"  Java Script! " → "javascript"     (lowercase, trim, strip special chars)
"lang:TypeScript" → "lang:typescript" (namespace preserved)
```

**Namespaced Tags** prevent semantic collisions:
- `lang:js` (JavaScript the language) vs `ext:js` (JS file extension)
- `topic:react` vs `lib:react`

This is enforced at the service level — all lookups and upserts use `normalizedName`.

### 3. Search Architecture

The `GET /entities/search` endpoint supports:

| Feature | Implementation |
|---------|---------------|
| **OR mode** | `$in` operator on tag IDs from TagAttachments |
| **AND mode** | Aggregation pipeline with `$group` + count check — entity must match ALL tags |
| **Full-text search** | MongoDB `$text` index on `title` and `content` |
| **Offset pagination** | `skip()` + `limit()` for simplicity |
| **Keyset pagination** | Cursor-based using `_id < lastSeenId` for O(1) lookups at scale |
| **Semantic expansion** | Expands search terms via synonyms and parent-child tag taxonomy |

### 4. Semantic Search — The Taxonomy Approach

When a user searches for `database`, the system can surface entities tagged with `postgresql`, `mysql`, etc.

**Implementation:** Tags have `parentTagId` and `synonyms` fields. The `expandTagSearch` method:

1. Finds tags matching the query directly or via synonyms
2. Traverses one level of parent-child relationships to find related tags
3. Returns the expanded tag ID set for the search query

**Future: The Vector Embedding Approach** — In production, we would use OpenAI's `text-embedding-3-small` to convert tag names into vectors and leverage MongoDB Atlas Vector Search with cosine similarity for truly semantic matching.

### 5. Tag Analytics

`GET /tags/analytics` uses an aggregation pipeline:

```javascript
[
  { $match: { createdAt: { $gte: N_days_ago } } },
  { $group: { _id: { tagId: "$tagId", type: "$entityType" }, count: { $sum: 1 } } },
  { $sort: { count: -1 } },
  { $lookup: { from: "tags", ... } }  // Enrich with tag metadata
]
```

**Indexing for Performance:**
- `{ tagId: 1, entityType: 1 }` — covers the `$group` stage
- `{ createdAt: -1 }` — covers the time-window `$match`

**Trade-off:** These indexes accelerate read-heavy analytics queries but add overhead to every `attach` write operation. For a knowledge management system where reads vastly outnumber writes, this is the correct balance.

### 6. Soft Deletes & Async Cleanup

Deleting a `Source` with thousands of tag attachments must not block the API:

- **Entities** and **Tags** use soft deletes (`isDeleted: true`)
- Tag attachment cleanup runs **asynchronously** — the delete response returns immediately
- **Production recommendation:** Delegate cleanup to a message queue (e.g., Bull/Redis) or a scheduled background job to guarantee delivery and allow retry on failure

### 7. Scale Considerations

| Concern | Strategy |
|---------|----------|
| **TagAttachments growing to millions** | Horizontal sharding on `entityId` ensures lookups remain O(1) |
| **High-traffic tag queries** | Compound indexes on `(entityId, tagId)` and `(tagId, entityType)` |
| **Pagination at depth** | Keyset pagination avoids the O(n) `skip()` cost at page 10,000+ |
| **Analytics aggregation** | Time-bounded queries with indexed `createdAt` prevent full collection scans |

---

## API Endpoints

### Tags

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/tags` | Create a tag (idempotent, with optional namespace/synonyms) |
| `POST` | `/tags/attach` | Attach a tag to an entity (idempotent) |
| `DELETE` | `/tags/detach` | Detach a tag from an entity |
| `GET` | `/tags` | List all tags (optional `?namespace=` filter) |
| `GET` | `/tags/analytics` | Tag usage analytics (`?days=30&entityType=Source&limit=20`) |
| `GET` | `/tags/:id` | Get tag by ID |
| `GET` | `/tags/entity/:entityId` | Get all tags for an entity |
| `DELETE` | `/tags/:id` | Soft-delete a tag |

### Entities

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/entities` | Create an entity (Source, Snippet, AIResponse) |
| `GET` | `/entities/search` | Search with tag filtering, pagination |
| `GET` | `/entities/:id` | Get entity by ID |
| `DELETE` | `/entities/:id` | Soft-delete an entity |

### Search Query Parameters

```
GET /entities/search?tags=javascript,react&tagMode=AND&type=Source&page=1&limit=20
GET /entities/search?tags=database&semantic=true          # expands to related tags
GET /entities/search?tags=javascript&cursor=507f1f77...   # keyset pagination
GET /entities/search?q=tutorial                           # full-text search
```

---

## Setup & Running

### Prerequisites

- Node.js >= 18
- MongoDB >= 6.0 (running locally or via Atlas)

### Installation

```bash
cd gistr
npm install
```

### Configuration

Copy `.env.example` to `.env` and update `MONGODB_URI` if needed:

```
MONGODB_URI=mongodb://localhost:27017/gistr
PORT=3000
```

### Run

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

### Swagger Docs

Visit `http://localhost:3000/api` for interactive API documentation.

---

## Database Indexes

All indexes are defined declaratively in the Mongoose schemas:

| Collection | Index | Purpose |
|------------|-------|---------|
| `tag_attachments` | `{ entityId: 1, tagId: 1 }` (unique) | Idempotent attachments, fast entity lookups |
| `tag_attachments` | `{ tagId: 1, entityType: 1 }` | Analytics grouping |
| `tag_attachments` | `{ entityId: 1, entityType: 1 }` | Entity-scoped queries |
| `tag_attachments` | `{ createdAt: -1 }` | Time-window analytics |
| `tags` | `{ normalizedName: 1 }` (unique) | Deduplication, fast lookup |
| `tags` | `{ namespace: 1 }` | Namespace filtering |
| `tags` | `{ parentTagId: 1 }` | Taxonomy traversal |
| `entities` | `{ type: 1 }` | Type filtering |
| `entities` | `{ title: 'text', content: 'text' }` | Full-text search |

---

## Non-Functional Requirements Addressed

- **Clean Module Boundaries**: Tags and Entities are independent NestJS modules communicating via explicit `exports`
- **Consistent API Responses**: Global `ResponseInterceptor` wraps all responses in `{ success, data, timestamp }`
- **Centralized Error Handling**: Global `AllExceptionsFilter` standardizes error responses with logging
- **Input Validation**: `class-validator` with `whitelist: true` and `forbidNonWhitelisted: true` rejects unknown fields
- **Extensibility**: Adding a new entity type requires only adding a value to the `EntityType` enum — no schema changes
