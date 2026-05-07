---
name: Google Analytics 4 integration
description: Módulo GA4 completo — OAuth 2.0 + ETL de métricas hacia tabla Metric unificada
type: project
---

Módulo `src/modules/google/` implementado en 2026-05-07.

**Files creados:**
- `src/modules/google/google.auth.repository.ts` — CRUD GoogleAccount (upsert idempotente)
- `src/modules/google/google.auth.service.ts` — OAuth 2.0 flow: buildAuthorizeUrl, exchangeCodeForToken, refreshAccessToken, getValidAccessToken (refresh proactivo <5 min), revokeToken
- `src/modules/google/google.auth.controller.ts` — Endpoints OAuth con CSRF state en cookies HttpOnly
- `src/modules/google/google.transformer.ts` — GA4 Data API v1 → Prisma.MetricCreateInput (dimensiones: date/sessionSource/sessionMedium; métricas: sessions/activeUsers/newUsers/screenPageViews/bounceRate/averageSessionDuration/conversions/totalRevenue)
- `src/modules/google/google.repository.ts` — upsertMetrics en batches de 50
- `src/modules/google/google.service.ts` — syncClient: itera cuentas del cliente, llama GA4 Data API, transforma y persiste
- `src/modules/google/google.controller.ts` — GET /google/sync?client=&start=&end=

**Schema:** modelo `GoogleAccount` en `prisma/schema.prisma` con `db push` aplicado (tabla `google_accounts`).

**Rutas registradas en app.ts:**
- GET  /google/auth
- GET  /auth/google/analytics/callback
- POST /google/auth/refresh
- DELETE /google/auth/revoke
- GET  /google/accounts
- GET  /google/sync?client=&start=YYYY-MM-DD&end=YYYY-MM-DD

**Env vars opcionales:** GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI

**Why:** integración solicitada por planning 06_google_analytics/02_backend.md para sincronizar tráfico web GA4 al mismo modelo Metric que Meta y TikTok.

**How to apply:** el campo `property_id` en GoogleAccount se guarda vacío al hacer OAuth; debe actualizarse con el property ID real antes de sincronizar. El ETL omite cuentas sin property_id configurado.
