# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start          # Development server with ts-node-dev (auto-reload, watches src/)
npm run build      # Compile TypeScript → dist/ via tsc
```

Database migrations:
```bash
npx prisma migrate dev --name <migration_name>   # Apply schema changes
npx prisma generate                               # Regenerate Prisma client after schema edits
```

## Architecture Overview

**FOBO Ads Backend** is a TypeScript/Express 5 service that syncs advertising metrics from Meta (Facebook/Instagram) and TikTok into PostgreSQL, then exposes a REST API for a dashboard SPA.

### Layers

| Layer | Path | Responsibility |
|---|---|---|
| Controllers | `src/modules/*/` | HTTP request/response, route parameters |
| Services | `src/modules/*/` | External API calls, ETL orchestration |
| Transformers | `src/modules/*/` | Platform-specific → unified schema conversion |
| Repositories | `src/modules/*/` | Prisma upsert/query operations |
| Core | `src/core/` | Config, DB connection, logger, HTTP client |

### Module Structure

Each platform module (`meta/`, `tiktok/`, `posts/`, `metrics/`) follows the same pattern: `controller → service → transformer → repository`.

**Meta module** (`src/modules/meta/`) is the most complex — it handles ads, organic posts, follower metrics, and Instagram media in one ETL pipeline via `meta.service.ts`. It fetches all ad accounts from the Business Manager (owned + client accounts), then processes them in batches.

**Metrics module** (`src/modules/metrics/`) is the read layer — it only queries the DB and exposes filtered/aggregated endpoints for the dashboard.

### Database Schema (Prisma / PostgreSQL)

Three tables defined in `prisma/schema.prisma`:

- **Metric** — ad campaign metrics (source, platform, client, date, campaign/adset/ad, KPIs). Unique on `(source, platform, client, date, campaign, adset, ad, ad_id)`.
- **OrganicMetric** — daily follower counts. Unique on `(source, client, date)`.
- **Post** — organic social posts with engagement metrics. Unique on `external_id`.

All writes use upsert to be idempotent.

### API Routes

**Sync (write):**
```
GET /meta/sync/business?start=YYYY-MM-DD&end=YYYY-MM-DD
GET /tiktok/sync?start=YYYY-MM-DD&end=YYYY-MM-DD
GET /posts/sync
```

**Query (read):**
```
GET /metrics/clients
GET /metrics?client=&source=&platform=&start=&end=
GET /metrics/summary?client=&source=&start=&end=
GET /metrics/organic?client=&source=&start=&end=
GET /metrics/posts?client=&source=&type=&status=&start=&end=
```

Static SPA routes (`/`, `/ads`, `/publicaciones`) serve `public/dashboard/index.html`.

### Key Patterns

- **Batching:** Meta upserts 50 metrics/batch, 15 posts/batch; TikTok paginates 100 records/page.
- **Retry:** Axios client in `src/core/utils/axios.ts` retries 3× with exponential backoff on 5xx/network errors.
- **Validation:** Zod validates both environment variables (`src/core/config/env.config.ts`) and post data before DB writes.
- **Logging:** Winston logger (`src/core/utils/logger.ts`) — debug level in dev, info in production.

## Environment Variables

Required (see `.env.example`):
```
DATABASE_URL
META_ACCESS_TOKEN          # System token for Business Manager
META_BUSINESS_MANAGER_ID
META_API_VERSION           # e.g. v25.0
```

Optional (TikTok, per-page overrides):
```
TIKTOK_ACCESS_TOKEN
TIKTOK_ADVERTISER_ID
META_AD_ACCOUNT_ID
META_PAGE_ID
META_INSTAGRAM_BUSINESS_ID
META_APP_ID
```
