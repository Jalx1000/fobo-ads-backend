# 05 — Migración de Módulos de Negocio

## Principio de migración

Cada módulo Express se porta a NestJS siguiendo este patrón:

```
ANTES (Express)                        DESPUÉS (NestJS)
─────────────────────────────────────────────────────
class MetaController {                 @Controller('meta')
  syncBusiness = async (req, res) =>   @Injectable()
    { ... }                            class MetaController {
}                                        @Post('metrics/sync')
new MetaController()                     @UseGuards(JwtAuthGuard, RolesGuard)
app.post('/meta/...', ctrl.sync)         @Roles('admin', 'super_admin')
                                         async sync(@Body() dto: SyncDto) { }
                                       }
```

Los `transformer.ts` y la lógica de queries en `repository.ts` se portan **sin cambios lógicos** — solo se agregan decoradores `@Injectable()`.

---

## Orden de migración por riesgo

### Semana 3 — Módulos sin dependencias externas

**1. Core Module** (base para todo)
```
PrismaService, ConfigModule, CacheModule, QueuesModule
Guards: JwtAuthGuard, RolesGuard, ApiKeyGuard
Decorators: @Roles, @CurrentUser, @Public
Interceptors: TransformInterceptor, BrandAccessInterceptor
Filters: HttpExceptionFilter
```

**2. Auth Module** (nuevo — login propio)
```
POST /auth/login
POST /auth/register
POST /auth/refresh
POST /auth/logout
GET  /auth/me
Estrategias JWT: JwtStrategy, JwtRefreshStrategy
UserSession management
Seed super_admin en bootstrap
```

**3. Users Module** (nuevo — CRUD de usuarios)
```
GET/POST /users
GET/PATCH/DELETE /users/:id
POST /users/:id/brands
DELETE /users/:id/brands/:brandId
Solo super_admin
```

**4. Brands Module**
```
Puerto directo de brands.controller.ts
GET /brands, GET /brands/:slugOrId
POST/PATCH/DELETE /brands  → admin/super_admin
Sin dependencias externas
Invalidar caché brands:all en mutaciones
```

**5. Metrics Module** (solo lectura)
```
GET /metrics
GET /metrics/clients
GET /metrics/summary
GET /metrics/organic
GET /metrics/posts
GET /metrics/geo
GET /metrics/devices
GET /metrics/report
Puerto directo de metrics.repository.ts
Agregar @UseInterceptors(CacheInterceptor) + BrandAccessInterceptor
```

---

### Semana 4 — Módulos con OAuth externo

**6. Meta Auth Module**
```
Endpoints OAuth:
  GET  /meta/auth               → @Roles(admin)
  GET  /auth/meta/callback      → @Public
  GET  /meta/accounts           → @Roles(admin)
  DELETE /meta/accounts/:id     → @Roles(admin)
  GET  /meta/pages/pending      → @Roles(admin)
  POST /meta/pages/confirm      → @Roles(admin)
  POST /meta/auth/sdk-token     → @Roles(admin)

Puerto directo de meta.auth.service.ts
Agregar @Roles y @UseGuards
```

**7. Meta Metrics Module** (ETL + BullMQ)
```
Endpoints:
  GET  /meta-metrics/brands     → viewer+
  GET  /meta-metrics/report     → viewer+, cache 10min
  GET  /meta-metrics/geo        → viewer+, cache 10min
  GET  /meta-metrics/devices    → viewer+, cache 10min
  POST /meta-metrics/sync       → admin+ → encola meta.sync job
  GET  /meta-metrics/adsets     → viewer+
  GET  /meta-metrics/ads        → viewer+
  GET/POST /meta-metrics/brands/:id/config → admin+

Processor: MetaSyncProcessor (@Processor('meta.sync'))
Puerto de meta.service.ts, meta.repository.ts, meta.transformer.ts
```

**8. Meta BM Module**
```
GET  /meta/bm/pages        → @Roles(admin)
GET  /meta/bm/adaccounts   → @Roles(admin)
POST /meta/bm/assign       → @Roles(admin)
Puerto directo de meta.bm.service.ts
```

---

### Semana 4 — TikTok

**9. TikTok Auth Module** (Login Kit)
```
GET  /tiktok/auth              → @Roles(admin)
GET  /auth/callback            → @Public
POST /tiktok/auth/refresh      → @Roles(admin)
POST /tiktok/auth/revoke       → @Roles(admin)
GET  /tiktok/auth/qr           → @Roles(admin)
GET  /tiktok/auth/qr/check     → @Roles(admin)
Puerto de tiktok.auth.service.ts
```

**10. TikTok Organic Module**
```
GET /tiktok/accounts          → viewer+, caché 5min
GET /tiktok/profile           → viewer+, caché 5min
GET /tiktok/profile/history   → viewer+, caché 10min
GET /tiktok/videos            → viewer+, caché 10min
GET /tiktok/ads/top           → viewer+, caché 10min
POST /tiktok/cron/daily       → @ApiKey (cron interno)
Puerto de tiktok.service.ts, tiktok.repository.ts
```

**11. TikTok Business Auth Module**
```
GET /tiktok-business/auth                         → @Roles(admin)
GET /auth/tiktok-account-holder/callback          → @Public
GET /tiktok-business/accounts                     → @Roles(admin)
Puerto de tiktok-business.auth.service.ts
```

**12. TikTok Business Metrics Module** (ETL + BullMQ)
```
GET  /tiktok-business-metrics           → viewer+, caché 10min
GET  /tiktok-business-metrics/summary   → viewer+, caché 10min
GET  /tiktok-business-metrics/daily     → viewer+, caché 10min
GET  /tiktok-business-metrics/campaigns → viewer+, caché 10min
POST /tiktok-business-metrics/sync      → admin+ → encola tiktok.sync job
POST /tiktok-business-metrics/cron/daily → @ApiKey

Processor: TiktokSyncProcessor (@Processor('tiktok.sync'))
Puerto de tiktok-business-metrics.service.ts, .repository.ts, .transformer.ts
```

---

### Semana 5 — Google y Posts

**13. Google Auth Module**
```
GET  /google/auth                              → @Roles(admin)
GET  /auth/google/analytics/callback          → @Public
POST /google/auth/refresh                     → @Roles(admin)
POST /google/auth/refresh-all                 → @Roles(super_admin)
DELETE /google/auth/revoke                    → @Roles(admin)
PATCH /google/auth/property                   → @Roles(admin)
GET  /google/accounts                         → @Roles(admin)
GET  /google/auth/properties                  → @Roles(admin)
GET  /google/accounts/:id/properties          → @Roles(admin)
Puerto de google.auth.service.ts
```

**14. Google Metrics Module** (ETL + BullMQ)
```
GET  /google-metrics             → viewer+, caché 10min
GET  /google-metrics/summary     → viewer+, caché 10min
GET  /google-metrics/sources     → viewer+, caché 10min
GET  /google-metrics/geo         → viewer+, caché 10min
GET  /google-metrics/devices     → viewer+, caché 10min
GET  /google-metrics/sync        → admin+ → encola google.sync job

Processor: GoogleSyncProcessor (@Processor('google.sync'))
Puerto de google-metrics.service.ts, .repository.ts, .transformer.ts
```

**15. Posts Module**
```
GET  /posts/clients    → viewer+
GET  /posts/sync       → admin+ → encola posts.sync job

Processor: PostsSyncProcessor (@Processor('posts.sync'))
Puerto de posts.service.ts, .repository.ts, .transformer.ts
```

**16. Accounts Module** (Social accounts unificado)
```
GET  /accounts                     → admin+
POST /accounts/discover            → admin+
POST /accounts/:id/assign          → admin+
POST /accounts/:id/unassign        → admin+
POST /accounts/:id/refresh         → admin+
DELETE /accounts/:id               → admin+
POST /cron/tokens/refresh          → @ApiKey → encola token.refresh jobs en batch

Puerto de accounts.service.ts, .repository.ts
```

---

### Semana 5 — Reports

**17. Reports Module**
```
GET  /reports/:brandId              → viewer+ (verificar brandAccess)
GET  /reports/:brandId/goals        → viewer+
POST /reports/:brandId/goals        → admin+
POST /reports/:brandId/analyze      → admin+ (llama Anthropic SDK)
Caché: report:{brandId}:{period} TTL 30min
Puerto de reports.service.ts, .repository.ts, reports.ai.ts
```

---

### Semana 5 — Scheduler

**18. Scheduler Module** (crons centralizados)
```typescript
@Injectable()
export class SyncSchedulerService {

  // Sync diario Meta — todas las marcas activas
  @Cron('0 1 * * *')  // 1 AM cada día
  async metaDailySync() {
    const brands = await this.brandsService.getActiveBrandsWithMeta();
    for (const brand of brands) {
      await this.metaSyncQueue.add('sync', {
        brandId: brand.id,
        triggeredBy: 'cron',
        ...yesterdayRange(),
      }, {
        jobId: `meta-daily-${brand.id}-${yesterday()}`,
        removeOnComplete: 100,
      });
    }
  }

  // Sync diario TikTok Business
  @Cron('0 2 * * *')  // 2 AM cada día
  async tiktokDailySync() { ... }

  // Sync diario Google Analytics
  @Cron('0 3 * * *')  // 3 AM cada día
  async googleDailySync() { ... }

  // Refresh de tokens proactivo
  @Cron('0 */4 * * *')  // Cada 4 horas
  async tokenRefreshCron() {
    // Encola token.refresh jobs para cuentas próximas a expirar
  }

  // TikTok daily snapshot (perfiles orgánicos)
  @Cron('0 0 * * *')  // Midnight
  async tiktokOrganic() { ... }
}
```

---

## Checklist de migración por módulo

Para cada módulo, verificar antes de marcar como completado:

```
□ @Injectable() en service y repository
□ @Controller() con prefijo de ruta
□ DTOs con class-validator en todos los inputs
□ @UseGuards(JwtAuthGuard) en todos los endpoints (o @Public() explícito)
□ @Roles(...) donde aplica
□ @UseInterceptors(CacheInterceptor) en GETs de lectura
□ BullMQ processor si tiene operaciones ETL externas
□ Swagger @ApiTags, @ApiOperation en controller
□ Test: endpoint responde 401 sin token
□ Test: endpoint responde 403 con rol insuficiente
□ Test: endpoint responde 200 con rol correcto
```
