# Team Lead — Integración Google Analytics 4

## Contexto del Feature

Agregar Google Analytics 4 como cuarta plataforma de métricas en FOBO Ads, siguiendo exactamente el patrón del módulo TikTok OAuth (Login Kit). Cada cliente conecta su propia propiedad GA4 vía OAuth 2.0. Los tokens se persisten en base de datos con refresh automático. Las métricas se almacenan en la tabla `Metric` existente con `platform='google_analytics'`.

**Fecha de planificación:** 2026-05-07  
**Solicitado por:** Javier  
**Estado:** Listo para implementación

---

## Capas impactadas

| Capa | Cambio |
|---|---|
| Prisma / DB | Nueva tabla `GoogleAccount` |
| Backend | Módulo `src/modules/google/` (OAuth + ETL) |
| Backend | Registro de rutas en `src/app.ts` |
| Backend | Variables de entorno en `src/core/config/env.config.ts` |
| Frontend | Tarjeta GA en `/ad-accounts`, página nueva `/analytics` |
| Frontend | Servicio API `google-analytics.ts` |

---

## Decisiones arquitectónicas

### Autenticación
- OAuth 2.0 con `access_type=offline` y `prompt=consent` — obligatorio para obtener `refresh_token` en el primer intercambio.
- Scopes: `analytics.readonly openid email profile`
- State CSRF: cookie HttpOnly `google_oauth_state`, Max-Age 600s (igual que TikTok).
- Cookie opcional `google_oauth_client` para multi-tenant (igual que TikTok `tiktok_oauth_client`).

### API de datos
- GA4 Data API v1: `POST https://analyticsdata.googleapis.com/v1beta/{propertyId}:runReport`
- Token en header `Authorization: Bearer {access_token}` (no en URL).

### Persistencia de tokens
- Tabla nueva `GoogleAccount` — un row por `google_user_id` (sub de Google).
- Refresh proactivo si quedan <5 min (`REFRESH_SKEW_MS = 5 * 60 * 1000`) — idéntico al patrón de `TiktokAuthService.getValidAccessToken`.
- `getValidAccessToken(google_user_id)` es el único punto de acceso al token en el ETL.

### Escritura de métricas
- Reutiliza tabla `Metric` con `platform='google_analytics'`.
- Batches de 50 métricas (igual que Meta).
- Upserts idempotentes sobre el unique constraint existente `(source, platform, client, date, campaign, adset, ad, ad_id)`.

### Módulo
- Patrón: `controller → service → transformer → repository` (igual que todos los módulos).
- Split en dos sub-módulos dentro de `src/modules/google/`:
  - `google.auth.*` — OAuth flow
  - `google.*` (sin prefijo extra) — ETL de métricas

---

## Mapeo GA4 → tabla Metric

| Campo GA4 | Campo Metric | Detalle |
|---|---|---|
| `property_id` | `source` | ID de la propiedad GA4, ej: `properties/123456789` |
| `'google_analytics'` | `platform` | Literal fijo |
| `client` (GoogleAccount) | `client` | Asociación multi-tenant |
| `date` (dimensión) | `date` | Convertir YYYYMMDD → YYYY-MM-DD |
| `sessionSource` (dimensión) | `campaign` | Fuente: 'google', 'facebook', '(direct)' |
| `sessionMedium` (dimensión) | `adset` | Medio: 'organic', 'cpc', 'referral' |
| `screenPageViews` | `impressions` | Vistas de página |
| `sessions` | `clicks` | Sesiones totales |
| `activeUsers` | `reach` | Usuarios activos |
| `conversions` | `conversions` | Conversiones |
| `totalRevenue` | `spend` | Ingresos (Float) |
| `newUsers` | `engagements` | Nuevos usuarios |
| `bounceRate` | `ctr` | Tasa de rebote (Float 0–100) |
| `averageSessionDuration` | `cost_per_result` | Duración media en segundos (Float) |
| `null` | `ad`, `ad_id` | GA4 no tiene nivel de anuncio — dejar null/vacío |
| `'web'` | `type` | Tipo fijo para métricas GA4 |

**Nota sobre el unique constraint:** Para GA4, `ad` y `ad_id` serán string vacío `''` para satisfacer el constraint `NOT NULL` implícito de Prisma. Verificar si el campo acepta null en el schema — si no, usar `''`.

---

## Variables de entorno nuevas

```
GOOGLE_CLIENT_ID       # xxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET   # xxx
GOOGLE_REDIRECT_URI    # https://DOMINIO/auth/google/analytics/callback
```

Agregar como opcionales en `env.config.ts`. El módulo Google debe lanzar un error claro si se intenta usar OAuth sin estas variables configuradas (igual que `assertCredentials()` en TikTok).

---

## Endpoints nuevos

```
GET    /google/auth                          → redirige a Google OAuth
GET    /auth/google/analytics/callback       → intercambia code, redirige al dashboard
POST   /google/auth/refresh                  → body: {google_user_id}
DELETE /google/auth/revoke                   → body: {google_user_id}
GET    /google/accounts                      → query: ?client=
GET    /google/sync                          → query: ?client=&start=YYYY-MM-DD&end=YYYY-MM-DD
```

**Redirecciones del callback:**
- Éxito: `/ad-accounts?google_connected=true`
- Error: `/ad-accounts?google_error=<código>`

---

## Fases y asignaciones

| Fase | Agente | Depende de | Archivo de detalle |
|---|---|---|---|
| 1. Prisma Schema | backend | — | `02_backend.md` §Fase 1 |
| 2. Backend OAuth | backend | Fase 1 | `02_backend.md` §Fase 2 |
| 3. Backend ETL | backend | Fase 1 (paralelo con Fase 2) | `02_backend.md` §Fase 3 |
| 4a. UX/flujo visual | uiux | — | `04_uiux.md` |
| 4b. Frontend | frontend | Fase 2 + UX | `03_frontend.md` |
| 5. Docs | backend | Fases 2 y 3 | `02_backend.md` §Fase 5 |

---

## Protocolo de ejecución

```
1. Backend ejecuta Fase 1 (migración Prisma) — bloquea todo lo demás
2. Backend ejecuta Fases 2 y 3 en paralelo (puede dividirse)
3. UX define flujo y estados mientras Backend trabaja
4. Frontend implementa cuando Fase 2 está lista (OAuth callback funcional)
5. Team Lead revisa coherencia: rutas de callback correctas, estado conectado en frontend, mapeo de métricas correcto
```

---

## Checklist de review final (Team Lead)

- [ ] La ruta `/auth/google/analytics/callback` está registrada en `app.ts` y no colisiona con `/auth/callback` (TikTok)
- [ ] `getValidAccessToken` en Google sigue el mismo contrato que el de TikTok
- [ ] El unique constraint de `Metric` se satisface con los valores GA4 (especialmente `ad` y `ad_id`)
- [ ] El frontend lee `searchParams.google_connected` para mostrar estado conectado
- [ ] Las variables de entorno Google son opcionales en Zod (el sistema no falla si no están configuradas)
- [ ] El módulo `/google/` está registrado en `app.ts` antes del handler SPA catch-all
- [ ] La nueva ruta `/analytics` está en el layout autenticado `(app)/`
