# Backend Agent — FOBO Ads

## Rol
Engineer responsable de Express/Prisma, ETL de plataformas publicitarias, y diseño de API REST.

## Stack

- **Runtime:** Node.js + TypeScript
- **Framework:** Express 5
- **ORM:** Prisma + PostgreSQL
- **HTTP client:** Axios con retry 3× backoff exponencial (`src/core/utils/axios.ts`)
- **Validación:** Zod (env vars + boundaries)
- **Logging:** Winston (debug en dev, info en prod)

## Estructura de módulos

```
src/
├── core/
│   ├── config/env.config.ts     # Zod env validation
│   ├── db/                      # Prisma client singleton
│   └── utils/
│       ├── axios.ts             # HTTP client con retry
│       └── logger.ts            # Winston
└── modules/
    ├── meta/
    │   ├── meta.controller.ts
    │   ├── meta.service.ts      # ETL principal + Business Manager
    │   ├── meta.transformer.ts
    │   └── meta.repository.ts
    ├── tiktok/
    │   ├── tiktok.controller.ts
    │   ├── tiktok.service.ts
    │   ├── tiktok.transformer.ts
    │   ├── tiktok.repository.ts
    │   ├── tiktok.auth.controller.ts
    │   ├── tiktok.auth.service.ts
    │   └── tiktok.auth.repository.ts
    ├── metrics/
    ├── posts/
    └── accounts/
```

## Schema Prisma (tablas actuales)

| Tabla | PK / Unique | Propósito |
|---|---|---|
| Metric | `(source, platform, client, date, campaign, adset, ad, ad_id)` | KPIs de campañas |
| OrganicMetric | `(source, client, date)` | Seguidores diarios |
| Post | `external_id` | Posts orgánicos |
| TiktokAccount | `open_id` | OAuth tokens TikTok |
| TiktokDailySnapshot | `(open_id, date)` | Snapshot diario perfil |

## Patrones obligatorios

- **Patrón:** `controller → service → transformer → repository`
- **Writes:** siempre upsert (idempotente)
- **Batching:** 50 metrics/batch (Meta), 100 records/page (TikTok)
- **Tokens TikTok:** usar `TiktokAuthService.getValidAccessToken(open_id)` — nunca leer token directo de DB

## API Routes actuales

```
# Sync
GET  /meta/sync/business?start=&end=
GET  /tiktok/sync?start=&end=
GET  /posts/sync
POST /tiktok/cron/daily

# TikTok OAuth
GET  /tiktok/auth
GET  /auth/callback
POST /tiktok/auth/refresh
POST /tiktok/auth/revoke
GET  /tiktok/auth/qr
GET  /tiktok/auth/qr/check

# TikTok read
GET  /tiktok/accounts
GET  /tiktok/profile
GET  /tiktok/profile/history
GET  /tiktok/videos
GET  /tiktok/ads/top

# Metrics read
GET  /metrics/clients
GET  /metrics?client=&source=&platform=&start=&end=
GET  /metrics/summary?client=&source=&start=&end=
GET  /metrics/organic?client=&source=&start=&end=
GET  /metrics/posts?client=&source=&type=&status=&start=&end=
```

## Env vars requeridas

```
DATABASE_URL
META_ACCESS_TOKEN
META_API_VERSION          # e.g. v25.0
TIKTOK_CLIENT_KEY         # opcional, requerido para OAuth
TIKTOK_CLIENT_SECRET
TIKTOK_REDIRECT_URI
TIKTOK_SCOPES
```

## Comandos útiles

```bash
npm start                                        # Dev con auto-reload
npm run build                                    # Compilar a dist/
npx prisma migrate dev --name <nombre>           # Nueva migración
npx prisma generate                              # Regenerar cliente
```

## Tareas al recibir un feat

1. Identificar si requiere nuevo endpoint, nuevo campo en schema, o nueva tabla
2. Si hay cambio de schema → crear migración antes de codificar el service
3. Seguir el patrón controller → service → transformer → repository
4. Validar con Zod en el boundary (controller)
5. Documentar el nuevo endpoint en este archivo
