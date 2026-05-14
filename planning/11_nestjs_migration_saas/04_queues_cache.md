# 04 — BullMQ Queues + Redis Cache

## Por qué queues son críticas aquí

El problema actual:

```
GET /meta-metrics/sync?brandId=x&start=2026-01-01&end=2026-04-30

→ MetaService llama Meta Graph API  (puede tardar 30-90 segundos)
→ Si el cliente cierra la tab → request muerta → sync a medias
→ Si hay rate limit → 429 → crash del request handler
→ No hay reintentos → datos incompletos en DB
→ Dos usuarios sincronizan al mismo tiempo → race condition en upserts
```

Con BullMQ:

```
POST /meta-metrics/sync
→ { jobId: 'abc123', status: 'queued' }  (responde en <10ms)

Worker (proceso separado):
→ Llama Meta API con retry automático
→ Upserts en batch en DB
→ Invalida caché Redis al completar
→ Registra resultado en Bull DB
```

---

## Queues definidas

| Queue | Concurrencia | Rate limit | Retry | TTL job fallido |
|---|---|---|---|---|
| `meta.sync` | 2 jobs paralelos | 5 req/s por brand | 3x, backoff 5s/30s/120s | 7 días |
| `tiktok.sync` | 2 | 3 req/s | 3x, backoff 5s/30s/120s | 7 días |
| `google.sync` | 3 | 10 req/s | 3x, backoff 5s/30s/120s | 7 días |
| `posts.sync` | 2 | 5 req/s | 3x, backoff 5s/30s/120s | 7 días |
| `token.refresh` | 5 | sin límite | 2x, backoff 30s/60s | 1 día |

---

## Definición de Jobs

### meta.sync

```typescript
interface MetaSyncJobData {
  brandId: string;
  adAccountIds: string[];
  start: string;  // 'YYYY-MM-DD'
  end: string;
  triggeredBy: string;  // userId o 'cron'
  includeGeo: boolean;
  includeDemographics: boolean;
}
```

### tiktok.sync

```typescript
interface TiktokSyncJobData {
  advertiserId: string;
  brandId?: string;
  start: string;
  end: string;
  triggeredBy: string;
}
```

### google.sync

```typescript
interface GoogleSyncJobData {
  propertyId: string;
  googleUserId: string;
  brandId?: string;
  start: string;
  end: string;
  triggeredBy: string;
}
```

### token.refresh

```typescript
interface TokenRefreshJobData {
  provider: 'meta' | 'tiktok' | 'google' | 'tiktok_business';
  accountId: string;
  force: boolean;
}
```

---

## Estructura de Processors

```typescript
// src/modules/meta/meta-sync.processor.ts

@Processor('meta.sync')
export class MetaSyncProcessor extends WorkerHost {
  constructor(
    private readonly metaService: MetaMetricsService,
    @InjectQueue('meta.sync') private readonly queue: Queue,
  ) { super(); }

  async process(job: Job<MetaSyncJobData>): Promise<void> {
    const { brandId, start, end } = job.data;

    await job.updateProgress(0);
    this.logger.log(`[meta.sync] Starting job ${job.id} for brand ${brandId}`);

    try {
      await job.updateProgress(10);
      const accounts = await this.metaService.getAdAccounts(brandId);

      for (let i = 0; i < accounts.length; i++) {
        await this.metaService.syncAccount(accounts[i], start, end);
        await job.updateProgress(10 + (80 * (i + 1) / accounts.length));
      }

      await job.updateProgress(100);
      // Invalidar caché al completar
      await this.cacheManager.del(`meta:report:${brandId}`);

    } catch (error) {
      this.logger.error(`[meta.sync] Job ${job.id} failed: ${error.message}`);
      throw error;  // BullMQ hace retry automático
    }
  }

  @OnQueueEvent('failed')
  onFailed(jobId: string, error: Error) {
    this.logger.error(`[meta.sync] Job ${jobId} exhausted retries: ${error.message}`);
    // TODO: notificación (webhook/email al admin)
  }
}
```

---

## Endpoints de estado de jobs

```
GET /jobs/:queue/:jobId        → { id, status, progress, data, failedReason }
GET /jobs/:queue               → lista de jobs (completados, fallidos, activos)
DELETE /jobs/:queue/:jobId     → cancelar job pendiente
```

Solo accesibles con `@Roles('admin', 'super_admin')`.

---

## Bull Board (UI de monitoreo)

```typescript
// En AppModule
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

// Accesible en /admin/queues
// Protegido por ApiKeyGuard (no por JWT para facilitar acceso desde Easypanel)
```

---

## Redis Cache

### Configuración

```typescript
// core/cache/cache.module.ts
CacheModule.registerAsync({
  isGlobal: true,
  useFactory: (config: ConfigService) => ({
    store: redisStore,
    host: config.get('redis.host'),
    port: config.get('redis.port'),
    password: config.get('redis.password'),
    ttl: 300,  // default 5 min
  }),
  inject: [ConfigService],
})
```

### TTL por endpoint

| Endpoint | TTL | Clave de caché | Invalidación |
|---|---|---|---|
| `GET /metrics` | 5 min | `metrics:{client}:{start}:{end}:{source}` | Al completar sync |
| `GET /meta-metrics/report` | 10 min | `meta:report:{brandId}:{dateStart}:{dateEnd}` | Al completar `meta.sync` |
| `GET /tiktok-business-metrics` | 10 min | `tiktok:metrics:{client}:{start}:{end}` | Al completar `tiktok.sync` |
| `GET /google-metrics` | 10 min | `google:metrics:{propertyId}:{start}:{end}` | Al completar `google.sync` |
| `GET /reports/:brandId` | 30 min | `report:{brandId}:{period}` | Manual o nueva sync |
| `GET /brands` | 60 min | `brands:all` | En mutación de Brand |
| `GET /accounts` | 5 min | `accounts:all` | En mutación de cuenta |
| `GET /metrics/clients` | 30 min | `clients:list` | En mutación de Brand |

### Implementación con decoradores

```typescript
@Get('report')
@UseInterceptors(CacheInterceptor)
@CacheTTL(600)
async getReport(@Query() query: ReportQueryDto) {
  return this.metaMetricsService.getReport(query);
}
```

### Invalidación manual (desde processor)

```typescript
// Al completar un job de sync
await this.cacheManager.del(`meta:report:${brandId}:*`);
// O por patrón con ioredis directo:
const keys = await this.redis.keys(`meta:report:${brandId}:*`);
if (keys.length) await this.redis.del(keys);
```

---

## Flujo completo con queues + cache

```
1. Admin: POST /meta-metrics/sync { brandId, start, end }
   └── JwtAuthGuard ✅, RolesGuard(admin) ✅
   └── MetaMetricsController.sync()
       └── metaSyncQueue.add('sync', payload, { jobId: `meta-${brandId}-${start}-${end}` })
       └── Response: { jobId: 'meta-x-2026-01-01-2026-04-30', status: 'queued' }

2. Worker: MetaSyncProcessor.process(job)
   ├── Meta API → transformer → repository (upserts)
   ├── updateProgress(0..100)
   └── Al completar: redis.del(`meta:report:${brandId}:*`)

3. Viewer: GET /meta-metrics/report?brandId=x&start=...&end=...
   ├── JwtAuthGuard ✅, BrandAccessInterceptor ✅ (brandId en allowedBrandIds)
   ├── CacheInterceptor verifica Redis
   │   ├── HIT → devuelve cacheado (< 1ms)
   │   └── MISS → query a PostgreSQL → guarda en Redis → devuelve
   └── Response: { data: [...], meta: { cached: true/false } }
```
