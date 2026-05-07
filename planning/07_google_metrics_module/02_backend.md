# 07 — Backend: módulo `google-metrics`

**Owner:** backend
**Depende de:** `01_team_lead.md`

---

## Fase 1 — Prisma schema

### 1.1 Añadir modelo `GoogleAnalyticsMetric` en `prisma/schema.prisma`

```prisma
model GoogleAnalyticsMetric {
  id                   String   @id @default(uuid())
  property_id          String
  client               String   // puede ser '' si la cuenta no tiene client asignado
  date                 String   // 'YYYY-MM-DD'
  session_source       String   @default("")
  session_medium       String   @default("")

  // Métricas nativas GA4
  sessions             Int      @default(0)
  active_users         Int      @default(0)
  new_users            Int      @default(0)
  screen_page_views    Int      @default(0)
  bounce_rate          Float    @default(0)   // 0-100
  avg_session_duration Float    @default(0)   // segundos
  key_events           Int      @default(0)
  event_count          Int      @default(0)
  total_revenue        Float    @default(0)

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt      @map("updated_at")

  @@unique([property_id, date, session_source, session_medium], name: "ga_metric_unique")
  @@index([client, date])
  @@index([property_id, date])
  @@map("google_analytics_metrics")
}
```

### 1.2 Comandos

```bash
npx prisma migrate dev --name add_google_analytics_metric
npx prisma generate
```

---

## Fase 2 — Script de migración de datos

### 2.1 Crear `scripts/migrate-ga4-to-dedicated-table.ts`

Estructura esperada:

```ts
import { prisma } from '../src/core/database/prisma.service';
import { logger } from '../src/core/utils/logger';

async function main() {
  // 1. Leer todas las filas GA4 de Metric
  const legacy = await prisma.metric.findMany({
    where: { platform: 'google_analytics' },
  });
  logger.info(`[GA4 migration] found ${legacy.length} legacy rows`);

  if (legacy.length === 0) {
    logger.info('[GA4 migration] nothing to migrate');
    return;
  }

  // 2. Mapeo inverso → schema nativo
  const transformed = legacy.map((m) => ({
    property_id:           m.source,            // source guarda el property_id
    client:                m.client,
    date:                  m.date,
    session_source:        m.campaign ?? '',
    session_medium:        m.adset    ?? '',
    sessions:              m.clicks,            // clicks → sessions
    active_users:          m.reach,             // reach → activeUsers
    new_users:             m.engagements,       // engagements → newUsers
    screen_page_views:     m.impressions,       // impressions → screenPageViews
    bounce_rate:           m.ctr,               // ctr → bounceRate
    avg_session_duration:  m.cost_per_result,   // cost_per_result → avgSessionDuration
    key_events:            m.conversions,       // conversions → keyEvents
    event_count:           m.cpm,               // cpm → eventCount
    total_revenue:         m.spend,             // spend → totalRevenue
  }));

  // 3. Upsert idempotente
  let inserted = 0;
  for (const row of transformed) {
    await prisma.googleAnalyticsMetric.upsert({
      where: {
        ga_metric_unique: {
          property_id:    row.property_id,
          date:           row.date,
          session_source: row.session_source,
          session_medium: row.session_medium,
        },
      },
      create: row,
      update: row,
    });
    inserted++;
  }
  logger.info(`[GA4 migration] upserted ${inserted} rows into google_analytics_metrics`);

  // 4. Validar conteo
  const finalCount = await prisma.googleAnalyticsMetric.count();
  if (finalCount < legacy.length) {
    logger.error(`[GA4 migration] ABORT: final count ${finalCount} < legacy ${legacy.length}`);
    process.exit(1);
  }

  // 5. Eliminar de Metric
  const { count: deleted } = await prisma.metric.deleteMany({
    where: { platform: 'google_analytics' },
  });
  logger.info(`[GA4 migration] deleted ${deleted} legacy rows from metrics`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error(`[GA4 migration] FAILED: ${err.message}`);
    process.exit(1);
  });
```

### 2.2 Ejecución

```bash
npx ts-node scripts/migrate-ga4-to-dedicated-table.ts
```

**Importante:** ejecutar tras Fase 1 y ANTES de Fase 5 (la limpieza). Mientras tanto, el endpoint viejo `/google/sync` sigue funcionando (escribiendo a la tabla nueva — ver Fase 3).

---

## Fase 3 — Crear módulo `src/modules/google-metrics/`

### 3.1 `google-metrics.transformer.ts`

Adaptar `google.transformer.ts` actual: producir `Prisma.GoogleAnalyticsMetricCreateInput[]` con campos nativos.

Firma:
```ts
static transform(
  response: GA4Response,
  propertyId: string,
  client: string,
): Prisma.GoogleAnalyticsMetricCreateInput[]
```

Reutilizar el parseo de fecha YYYYMMDD → YYYY-MM-DD y el parseo de dimensiones/métricas. Cambiar el shape de salida al schema nativo.

### 3.2 `google-metrics.repository.ts`

Métodos:

```ts
class GoogleMetricsRepository {
  static async upsertMetrics(metrics: Prisma.GoogleAnalyticsMetricCreateInput[]): Promise<number>

  static async getMetrics(filters: {
    property_id?: string;
    client?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<GoogleAnalyticsMetric[]>

  static async getSummary(filters: { ... }): Promise<{
    sessions: number;
    active_users: number;
    new_users: number;
    screen_page_views: number;
    key_events: number;
    event_count: number;
    total_revenue: number;
    bounce_rate: number;          // promedio ponderado por sessions
    avg_session_duration: number; // promedio ponderado por sessions
  }>

  static async getSources(filters: { ... }): Promise<Array<{
    session_source: string;
    session_medium: string;
    sessions: number;
    active_users: number;
    screen_page_views: number;
    key_events: number;
    event_count: number;
  }>>
}
```

- Upsert: batch de 50, mismo patrón que `google.repository.ts` actual
- `getSources` usa `prisma.googleAnalyticsMetric.groupBy({ by: ['session_source','session_medium'], ... })`
- Los promedios ponderados de `bounce_rate` y `avg_session_duration` se calculan en JS sobre `findMany` (Prisma `groupBy` no soporta weighted avg directamente, y el volumen de filas es bajo)

### 3.3 `google-metrics.service.ts`

Mover toda la lógica de `google.service.ts` actual:

```ts
class GoogleMetricsService {
  private authService = new GoogleAuthService();

  // Sync por property_id concreto (un solo account)
  async syncProperty(propertyId: string, start: string, end: string): Promise<{ synced: number }>

  // Lectura
  async getMetrics(filters): Promise<...>
  async getSummary(filters): Promise<...>
  async getSources(filters): Promise<...>
}
```

Importante: `syncProperty` recibe `property_id` (no `client`). Internamente:
1. Buscar el `GoogleAccount` por `property_id` (nuevo método en `GoogleAuthRepository.findByPropertyId`)
2. `getValidAccessToken(account.google_user_id)`
3. POST a GA4 Data API
4. `GoogleMetricsTransformer.transform(response, account.property_id, account.client)`
5. `GoogleMetricsRepository.upsertMetrics(...)`

### 3.4 `google-metrics.controller.ts`

```ts
class GoogleMetricsController {
  private service = new GoogleMetricsService();

  getMetrics  = async (req, res) => { /* ?property_id=&client=&start=&end= */ }
  getSummary  = async (req, res) => { /* mismo filtro */ }
  getSources  = async (req, res) => { /* mismo filtro */ }
  sync        = async (req, res) => { /* ?property_id=&start=&end= */ }
}
```

Manejo de errores en `sync`: preservar el shape actual (`error`, `reason`, `google_error`) para que el frontend siga detectando `SERVICE_DISABLED`.

---

## Fase 4 — Wiring en `app.ts`

### 4.1 Eliminar
```ts
import { GoogleController } from './modules/google/google.controller';   // ELIMINAR
const googleController = new GoogleController();                          // ELIMINAR
app.get('/google/sync', googleController.sync);                           // ELIMINAR
```

### 4.2 Añadir
```ts
import { GoogleMetricsController } from './modules/google-metrics/google-metrics.controller';

const googleMetricsController = new GoogleMetricsController();
app.get('/google-metrics',         googleMetricsController.getMetrics);
app.get('/google-metrics/summary', googleMetricsController.getSummary);
app.get('/google-metrics/sources', googleMetricsController.getSources);
app.get('/google-metrics/sync',    googleMetricsController.sync);
```

### 4.3 Actualizar la SPA fallback middleware
La condición actual lista los prefijos de API. Añadir `/google-metrics`:

```ts
if (!req.path.startsWith('/metrics')
 && !req.path.startsWith('/meta')
 && !req.path.startsWith('/tiktok')
 && !req.path.startsWith('/auth')
 && !req.path.startsWith('/google')         // cubre /google/auth y /google-accounts
 && !req.path.startsWith('/google-metrics') // NUEVO
 && !req.path.startsWith('/accounts')
 && !req.path.startsWith('/brands')
 && !req.path.startsWith('/posts')) { ... }
```

---

## Fase 5 — Limpieza

### 5.1 Eliminar archivos del módulo `google/`
```
src/modules/google/google.controller.ts     ← ELIMINAR
src/modules/google/google.service.ts        ← ELIMINAR
src/modules/google/google.transformer.ts    ← ELIMINAR
src/modules/google/google.repository.ts     ← ELIMINAR
```

Permanecen:
```
src/modules/google/google.auth.controller.ts
src/modules/google/google.auth.service.ts
src/modules/google/google.auth.repository.ts
```

### 5.2 Añadir helper en `GoogleAuthRepository`

```ts
static async findByPropertyId(property_id: string): Promise<GoogleAccount | null> {
  return prisma.googleAccount.findFirst({ where: { property_id } });
}
```

### 5.3 Limpiar `metrics.repository.ts`

Eliminar las dos ocurrencias de:
```ts
if (platform !== 'google_analytics') where.type = 'ad';
```

Reemplazar por:
```ts
where.type = 'ad';
```

(En `getMetrics` línea 22 y `getSummary` línea 50.)

Verificar también `getReport` — ya filtra por `type: 'ad'` directamente, no requiere cambios.

---

## Checklist backend

- [ ] Modelo Prisma añadido y migración aplicada
- [ ] Script de migración escrito, probado en staging, ejecutado en prod
- [ ] Conteo legacy = conteo nuevo antes del delete
- [ ] Filas GA4 eliminadas de `metrics`
- [ ] `src/modules/google-metrics/` con 4 archivos
- [ ] 4 endpoints registrados en `app.ts`
- [ ] Archivos viejos del módulo `google/` eliminados
- [ ] `metrics.repository.ts` sin el caso especial
- [ ] `npm run build` sin errores de TypeScript
- [ ] Probar manualmente cada endpoint con el dashboard
