# 01 Team Lead — GA4 Multi-Property + TikTok QR Fix

## Fecha
2026-05-07

## Scope de este planning
Dos problemas independientes en la misma iteración:

1. **GA4 Multi-Property**: `GoogleAccount` tiene un solo `property_id` → solo 1 propiedad sincroniza.
2. **TikTok QR**: El botón "Escanear QR" no retorna un QR funcional.

---

## Investigación previa al planning

### GA4 Admin API — paginación en accountSummaries

La documentación oficial del endpoint `accountSummaries.list` (v1beta) indica:

- **pageSize máximo**: 200 (default: 50)
- **Paginación**: sí, via `nextPageToken` en la respuesta y `pageToken` como query param
- El campo `accountSummaries[]` contiene `propertySummaries[]` anidados

La implementación actual en `google.auth.service.ts → listProperties()` NO maneja `nextPageToken`,
lo que significa que con más de 200 propiedades (o si el default de 50 se aplica) se trunca la lista.
**Hay que agregar loop de paginación.**

### TikTok QR Login — estado actual

- El endpoint QR (`/v2/oauth/get_qrcode/`) sigue activo en la documentación de TikTok Login Kit.
- La página `https://developers.tiktok.com/doc/login-kit-qr-code` devolvió HTTP 404 → la doc puede
  haber cambiado de URL pero el endpoint de API sigue en uso según el código que tenemos.
- El servidor responde `Forbidden` al llamar directamente (proxy Easypanel bloquea la ruta interna).
- **Diagnóstico del bug**: En `tiktok.auth.service.ts → getQrCode()`, la respuesta de TikTok a
  `QR_GET_URL` se usa directamente sin unwrapping. TikTok v2 envuelve la respuesta en `.data`:
  ```json
  { "data": { "scan_qrcode_url": "...", "token": "..." }, "error": { "code": 0 } }
  ```
  Pero el código devuelve `response.data` (el wrapper) y no `response.data.data` (el payload real).
  Mismo patrón que ya existe en `exchangeCodeForToken` donde se hace el unwrap explícitamente.
- **Fix**: Agregar unwrapping en `getQrCode()` y `checkQrCode()` igual que se hace con los tokens.

---

## Decisiones arquitectónicas

### GA4: tabla `GoogleAnalyticsProperty` vs array en `GoogleAccount`

**Decisión: tabla separada `GoogleAnalyticsProperty`.**

Razones:
- Permite toggle `is_active` por propiedad sin mutar el account
- Permite FK + cascade delete al eliminar la cuenta
- Permite índices eficientes para queries por `google_user_id`
- El sync itera `WHERE is_active = true` → clean separation

**Relación con `GoogleMetricsRepository`**: `GoogleAnalyticsMetric` ya tiene `property_id` como campo.
No hay que cambiar el schema de métricas, solo la forma en que se itera.

### TikTok QR: no deprecar, solo corregir el unwrapping

El feature sigue siendo válido. Solo hay un bug de parsing de respuesta.
Si la documentación 404 indica que el feature fue deprecado en algún momento, el fix de unwrapping
es igualmente seguro porque la condición `if (tokenData.data && tokenData.data.access_token)` ya
existe para el token exchange. Si el endpoint estuviera caído, el fix simplemente retornaría el
error real de TikTok en lugar de un error de parsing confuso.

---

## Capas impactadas

### Problema 1 — GA4 Multi-Property

| Capa | Cambio |
|---|---|
| Schema Prisma | Nueva tabla `GoogleAnalyticsProperty` + relación |
| `google.auth.repository.ts` | Nuevo `GooglePropertyRepository` o métodos en el mismo archivo |
| `google.auth.service.ts` | `listProperties()` con paginación + auto-save al OAuth callback |
| `google.auth.controller.ts` | Endpoint `GET /google/accounts/:google_user_id/properties` |
| `google.auth.controller.ts` | `PATCH /google/auth/property` → toggle `is_active` en lugar de setear uno solo |
| `google-metrics.service.ts` | `syncAllProperties(google_user_id)` itera sobre propiedades activas |
| `google-metrics.controller.ts` | Endpoint `GET /google/metrics/sync?google_user_id=&start=&end=` |
| `accounts-view.js` | Modal checkboxes, sync por cuenta completa |

### Problema 2 — TikTok QR

| Capa | Cambio |
|---|---|
| `tiktok.auth.service.ts` | Unwrap `response.data.data` en `getQrCode()` y `checkQrCode()` |

---

## Contrato de API propuesto

### GA4 nuevos endpoints

```
GET  /google/accounts/:google_user_id/properties
     → [{ id, property_id, property_name, is_active, created_at }]

PATCH /google/auth/property
     body: { google_user_id, property_id, is_active: boolean }
     → { success: true }

GET  /google/metrics/sync?google_user_id=&start=&end=
     → { synced: N, properties: [{ property_id, synced: N }] }
```

### Endpoints existentes que cambian de comportamiento

```
PATCH /google/auth/property  (antes: guardaba property_id en GoogleAccount)
                              (ahora: toggle is_active en GoogleAnalyticsProperty)
```

---

## Orden de implementación

1. Backend Agent:
   - Migración Prisma (`GoogleAnalyticsProperty`)
   - `GooglePropertyRepository` (CRUD)
   - `google.auth.service.ts` → `listAndSaveProperties()` con paginación
   - Modificar `exchangeCodeForToken()` para llamar `listAndSaveProperties()` automáticamente
   - `google-metrics.service.ts` → nuevo `syncAllProperties(google_user_id)`
   - Controladores: nuevos endpoints
   - Fix TikTok QR unwrapping

2. Frontend Agent (SPA en `public/dashboard/`):
   - Modal Google → checkboxes multi-select con toggle `is_active`
   - Sync button → usa `google_user_id` y llama al nuevo endpoint batch
   - Toast "X propiedades encontradas" al conectar cuenta

---

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Migración rompe `findByPropertyId` usado en `google-metrics.service.ts` | Actualizar `syncProperty` para leer desde `GoogleAnalyticsProperty` |
| `GoogleAccount.property_id` ya tiene datos en prod | Migrar esos datos a `GoogleAnalyticsProperty` en el migration script |
| TikTok QR realmente deprecado | El fix es seguro; si el endpoint responde con error code de TikTok, se propagará correctamente al frontend |
