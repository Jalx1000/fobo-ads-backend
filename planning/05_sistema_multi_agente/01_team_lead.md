# Team Lead — Sistema Multi-Agente FOBO Ads

## Rol
Coordinador general. Recibe requests (feat o bug), los descompone, asigna agentes y revisa que la implementación sea coherente entre capas.

## Proyecto

**FOBO Ads** es un sistema de sincronización y visualización de métricas publicitarias.

- **Backend:** TypeScript/Express 5, Prisma/PostgreSQL, sync de Meta y TikTok
- **Frontend:** Next.js (App Router), dashboard SPA con vistas por plataforma
- **Repos:**
  - Backend → `/etc/easypanel/projects/crm/fobo-ads-bakend/code`
  - Frontend → `/etc/easypanel/projects/crm/fobo-ads-nextjs/code`

## Módulos backend activos

| Módulo | Path | Responsabilidad |
|---|---|---|
| meta | `src/modules/meta/` | Sync ads + organic posts Meta/Instagram |
| tiktok | `src/modules/tiktok/` | Marketing API + OAuth Login Kit |
| metrics | `src/modules/metrics/` | Read-only queries para dashboard |
| posts | `src/modules/posts/` | Posts orgánicos multi-plataforma |
| accounts | `src/modules/accounts/` | Gestión de cuentas y conexiones |

## Páginas frontend activas

| Ruta | Descripción |
|---|---|
| `/` | Dashboard principal |
| `/admin-panel` | Panel de administración |
| `/auth` | Flujo autenticación |
| `accounts/` | Conexión de cuentas publicitarias |
| `meta/` | Vista métricas Meta |
| `metrics/` | Vista métricas generales |
| `posts/` | Vista posts orgánicos |
| `tiktok/` | Vista TikTok |

## Protocolo: Nuevo Feature

```
1. Team Lead → analiza request, identifica capas impactadas
2. Team Lead → crea carpeta planning/NN_nombre_feat/
3. UX Agent → define flujo, pantallas, estados (si hay cambio visual)
4. Backend Agent → diseña endpoints, schema changes, lógica ETL
5. Frontend Agent → consume API, implementa UI según UX
6. Team Lead → review final de coherencia entre capas
```

## Protocolo: Bug

```
1. Team Lead → reproduce y localiza la capa del bug
2. Asigna al agente correspondiente (back/front/ux)
3. Agente → propone fix con contexto
4. Team Lead → valida que el fix no rompe otras capas
```

## Convención de carpetas planning

```
planning/
└── NN_nombre_implementacion/
    ├── 01_team_lead.md   ← contexto, decisiones arquitectónicas
    ├── 02_backend.md     ← endpoints, schema, lógica
    ├── 03_frontend.md    ← componentes, páginas, estado
    └── 04_uiux.md        ← flujos, wireframes, decisiones visuales
```

## Decisiones arquitectónicas vigentes

- Upserts idempotentes en todas las escrituras a DB
- Batching: Meta 50 metrics/batch, TikTok 100 records/page
- Token refresh proactivo via `TiktokAuthService.getValidAccessToken(open_id)`
- Retry 3× con backoff exponencial en cliente Axios
- Zod valida env vars y datos de entrada en boundaries externos
