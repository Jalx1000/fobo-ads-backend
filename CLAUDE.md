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

No test suite is configured (`npm test` exits with an error).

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

Each platform module (`meta/`, `tiktok/`, `posts/`, `metrics/`) follows `controller → service → transformer → repository`.

**Meta module** (`src/modules/meta/`) handles ads, organic posts, follower metrics, and Instagram media in one ETL pipeline via `meta.service.ts`. It fetches all ad accounts from the Business Manager (owned + client accounts), then processes them in batches.

**TikTok module** is split in two:
- `tiktok.controller/service/transformer/repository` — Marketing API (ads sync, top ads, daily cron for linked profiles).
- `tiktok.auth.controller/service/repository` — Login Kit OAuth flow (authorize URL, code exchange, token refresh, revoke, QR login). Tokens are persisted in `TiktokAccount` and refreshed proactively when <5 min remain.

**Metrics module** (`src/modules/metrics/`) is read-only — queries the DB and exposes filtered/aggregated endpoints for the dashboard.

### Database Schema (Prisma / PostgreSQL)

Five tables defined in `prisma/schema.prisma`:

- **Metric** — ad campaign metrics (source, platform, client, date, campaign/adset/ad, KPIs). Unique on `(source, platform, client, date, campaign, adset, ad, ad_id)`.
- **OrganicMetric** — daily follower counts. Unique on `(source, client, date)`.
- **Post** — organic social posts with engagement metrics. Unique on `external_id`.
- **TiktokAccount** — one row per linked TikTok user (`open_id` PK); stores OAuth tokens, expiry timestamps, profile stats, and optional `client` association for multi-tenant use.
- **TiktokDailySnapshot** — daily profile stat snapshots (followers, likes, etc.) keyed on `(open_id, date)`. Written by the daily cron.

All writes use upsert to be idempotent.

### API Routes

**Sync (write):**
```
GET  /meta/sync/business?start=YYYY-MM-DD&end=YYYY-MM-DD
GET  /tiktok/sync?start=YYYY-MM-DD&end=YYYY-MM-DD
GET  /posts/sync
POST /tiktok/cron/daily
```

**TikTok OAuth:**
```
GET  /tiktok/auth              # Redirect to TikTok authorize URL
GET  /auth/callback            # OAuth callback, exchanges code for tokens
POST /tiktok/auth/refresh      # Refresh a stored token by open_id
POST /tiktok/auth/revoke       # Revoke a token by open_id
GET  /tiktok/auth/qr           # Start QR login session
GET  /tiktok/auth/qr/check     # Poll QR status; auto-exchanges code when confirmed
```

**TikTok read:**
```
GET /tiktok/accounts
GET /tiktok/profile
GET /tiktok/profile/history
GET /tiktok/videos
GET /tiktok/ads/top
```

**Query (read):**
```
GET /metrics/clients
GET /metrics?client=&source=&platform=&start=&end=
GET /metrics/summary?client=&source=&start=&end=
GET /metrics/organic?client=&source=&start=&end=
GET /metrics/posts?client=&source=&type=&status=&start=&end=
```

Static SPA routes (`/`, `/ads`, `/publicaciones`, `/tiktok`) serve `public/dashboard/index.html`.

### Key Patterns

- **Batching:** Meta upserts 50 metrics/batch, 15 posts/batch; TikTok paginates 100 records/page.
- **Retry:** Axios client in `src/core/utils/axios.ts` retries 3× with exponential backoff on 5xx/network errors.
- **Validation:** Zod validates environment variables (`src/core/config/env.config.ts`) and post data before DB writes.
- **Logging:** Winston logger (`src/core/utils/logger.ts`) — debug level in dev, info in production.
- **Token refresh:** `TiktokAuthService.getValidAccessToken(open_id)` handles proactive refresh; callers should use it instead of reading the token directly from the DB.

## Environment Variables

Required:
```
DATABASE_URL
META_ACCESS_TOKEN          # System token for Business Manager
META_API_VERSION           # e.g. v25.0
```

Optional (TikTok Login Kit — all three required together for OAuth to work):
```
TIKTOK_CLIENT_KEY
TIKTOK_CLIENT_SECRET
TIKTOK_REDIRECT_URI
TIKTOK_SCOPES              # default: user.info.basic
```

Optional (per-page overrides / TikTok Marketing API):
```
TIKTOK_ACCESS_TOKEN
TIKTOK_ADVERTISER_ID
META_AD_ACCOUNT_ID
META_PAGE_ID
META_INSTAGRAM_BUSINESS_ID
META_BUSINESS_MANAGER_ID
META_APP_ID
```
