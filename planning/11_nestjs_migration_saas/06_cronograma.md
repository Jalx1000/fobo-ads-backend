# 06 — Cronograma por Fases

## Vista general (9 semanas)

```
Sem 1   Sem 2   Sem 3   Sem 4   Sem 5   Sem 6   Sem 7   Sem 8   Sem 9
 [S1]    [S2]    [S3]    [S4]    [S5]    [S6]    [S7]    [S8]    [S9]
  │       │       │       │       │       │       │       │       │
Infra   Core   Auth+   Meta+   TikTok  Google  Sched   QA     Deploy
Redis  Module  Users  Brands  Organic  Posts  +Crons  Load   Prod
        +DI   Roles  MetaETL  TikBiz  Reports  Sec   Test   Monitor
```

***

## SEMANA 1 — Infraestructura y scaffold

**Equipo: DevOps + Backend**

### DevOps

- [ ] Levantar Redis en Easypanel (mismo stack del proyecto)
- [ ] Variables de entorno base: `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`
- [ ] Health check Redis desde contenedor backend
- [ ] Crear rama `feature/nestjs-migration` desde `dev`
- [ ] Configurar branching strategy: feature branches → nestjs-migration → dev → main

### Backend

- [ ] `nest new fobo-ads-nest --strict` en directorio separado
- [ ] Instalar dependencias core:
  ```bash
  npm i @nestjs/config @nestjs/jwt @nestjs/schedule @nestjs/swagger
  npm i @nestjs/bullmq bullmq ioredis
  npm i @nestjs/cache-manager cache-manager-redis-yet
  npm i class-validator class-transformer bcryptjs
  npm i @nestjs/axios axios axios-retry
  npm i @prisma/client prisma
  ```
- [ ] Configurar `tsconfig.json` con `experimentalDecorators` + `emitDecoratorMetadata`
- [ ] `PrismaService` como `@Injectable()`
- [ ] Copiar `schema.prisma` y correr `prisma generate`
- [ ] Verificar que NestJS arranca y conecta a PostgreSQL existente

**Criterio de salida:** `npm run start:dev` sin errores, `prisma.$connect()` exitoso.

***

## SEMANA 2 — Core Module (infraestructura NestJS)

**Equipo: Backend senior**

- [ ] `ConfigModule.forRoot()` con todos los `registerAs()`:
  - `app.config.ts`, `auth.config.ts`, `redis.config.ts`
  - `meta.config.ts`, `tiktok.config.ts`, `google.config.ts`
  - Validación con Joi en `app.module.ts`
- [ ] `CacheModule.registerAsync` con Redis
- [ ] `BullModule.forRootAsync` con Redis + 5 queues declaradas
- [ ] Guards globales: `JwtAuthGuard`, `RolesGuard`, `ApiKeyGuard`
- [ ] Decoradores: `@Roles()`, `@CurrentUser()`, `@Public()`
- [ ] `TransformInterceptor` global (respuesta `{ data, meta }`)
- [ ] `HttpExceptionFilter` global
- [ ] `BrandAccessInterceptor`
- [ ] Swagger configurado en `main.ts`
- [ ] `GET /health` → status DB + Redis

**Criterio de salida:** Guards y caché funcionan, `/health` devuelve `{ db: ok, redis: ok }`.

***

## SEMANA 3 — Auth + Users + Brands + Metrics

**Equipo: Backend (2 devs en paralelo)**

### Dev 1: Auth + Users

- [ ] Schema Prisma: `User`, `UserSession`, `UserBrandAccess`, `enum UserRole`
- [ ] `prisma migrate dev --name add_auth_users`
- [ ] `AuthModule`: login, register, refresh, logout, me
- [ ] `JwtStrategy` + `JwtRefreshStrategy`
- [ ] `UsersModule`: CRUD completo, asignación de marcas
- [ ] Seed de `super_admin` en bootstrap
- [ ] Test manual: login → JWT → acceder endpoint protegido

### Dev 2: Brands + Metrics

- [ ] `BrandsModule`: port directo de `brands.controller.ts`
  - Agregar `@Roles`, invalidación de caché
- [ ] `MetricsModule`: port de `metrics.controller.ts` + `metrics.repository.ts`
  - Agregar `@UseInterceptors(CacheInterceptor)` en todos los GET
  - `BrandAccessInterceptor` para filtrar por marcas del usuario
- [ ] Test manual: viewer solo ve métricas de sus marcas

**Criterio de salida:** Login funciona, JWT válido, brands y metrics devuelven data.

***

## SEMANA 4 — Meta completo + TikTok Auth

**Equipo: Backend (2 devs en paralelo)**

### Dev 1: Meta

- [ ] `MetaAuthModule`: port de `meta.auth.service.ts`
  - Todos los endpoints con `@Roles`
  - Callbacks con `@Public`
- [ ] `MetaBmModule`: port de `meta.bm.controller.ts`
- [ ] `MetaMetricsModule`: port de `meta-metrics.service.ts`
  - `MetaSyncProcessor` con BullMQ
  - `POST /meta-metrics/sync` → encola job (no sync directo)
  - Caché en todos los GET
- [ ] Test: vincular cuenta Meta, disparar sync, verificar job en Bull Board

### Dev 2: TikTok

- [ ] `TiktokAuthModule`: port de `tiktok.auth.service.ts` (Login Kit)
  - QR flow incluido
- [ ] `TiktokOrganicModule`: port de `tiktok.service.ts`
  - Caché en todos los GET
- [ ] `TiktokBusinessAuthModule`: port de `tiktok-business.auth.service.ts`
- [ ] `TiktokBusinessMetricsModule`: port + `TiktokSyncProcessor`
  - `POST /tiktok-business-metrics/sync` → encola job

**Criterio de salida:** OAuth flows completos Meta y TikTok, syncs encolados, Bull Board muestra jobs.

***

## SEMANA 5 — Google + Posts + Reports + Scheduler

**Equipo: Backend (2 devs en paralelo)**

### Dev 1: Google + Posts

- [ ] `GoogleAuthModule`: port de `google.auth.service.ts`
- [ ] `GoogleMetricsModule`: port + `GoogleSyncProcessor`
- [ ] `PostsModule`: port + `PostsSyncProcessor`
- [ ] `AccountsModule`: port + token.refresh queue

### Dev 2: Reports + Scheduler

- [ ] `ReportsModule`: port de `reports.service.ts` + `reports.ai.ts`
  - Caché 30min por `brandId + period`
  - Roles: viewer puede ver, admin puede generar análisis
- [ ] `SchedulerModule`: todos los `@Cron()` centralizados
  - Meta daily (1 AM), TikTok daily (2 AM), Google daily (3 AM)
  - Token refresh (cada 4h)
  - TikTok organic snapshot (midnight)
- [ ] SPA routing: servir `public/dashboard/index.html` para rutas frontend

**Criterio de salida:** Todas las rutas funcionan, crons declarados, SPA sirve correctamente.

***

## SEMANA 6 — Seguridad + Observabilidad

**Equipos: Ciberseguridad + Backend**

- [ ] Rate limiting con `@nestjs/throttler`:
  - Global: 100 req/min
  - `/auth/login`: 10 req/15min por IP
  - `/*/sync`: 10 req/min por usuario
- [ ] Helmet middleware (security headers)
- [ ] CORS restrictivo (whitelist de dominios)
- [ ] Audit log: tabla `AuditLog` en DB para syncs disparados manualmente
- [ ] Bull Board protegido con `ApiKeyGuard` en `/admin/queues`
- [ ] Swagger disponible solo en `NODE_ENV=development`
- [ ] Revisar que ningún callback OAuth sea accesible sin `@Public()` explícito
- [ ] Revisar que tokens nunca se loggean (logger sanitization)

**Criterio de salida:** OWASP Top 10 checklist completado.

***

## SEMANA 7 — QA + Testing

**Equipo: QA + Tester**

### QA (automatizado)

- [ ] Tests de integración Auth: login, refresh, logout, 401, 403
- [ ] Tests de integración Brands: CRUD con diferentes roles
- [ ] Tests de integración Metrics: filtrado por brandAccess
- [ ] Tests de processors BullMQ (sandbox mode)
- [ ] Test: sync Meta con retry simulando 429

### Tester (manual)

- [ ] Flujo completo: register → login → vincular Meta → sync → ver reporte
- [ ] Flujo TikTok QR: scan con dispositivo real
- [ ] Flujo Google: vincular GA4, sync, ver métricas
- [ ] Verificar que `viewer` no puede disparar syncs ni ver otras marcas
- [ ] Verificar invalidación de caché post-sync
- [ ] Bull Board: cancelar job, reintentar job fallido

### Load testing (k6)

- [ ] 50 usuarios concurrentes en endpoints de lectura
- [ ] 10 syncs simultáneos → verificar que van a cola, no bloquean HTTP
- [ ] Cache hit rate > 80% en endpoints frecuentes

**Criterio de salida:** 0 regresiones vs Express, todos los flujos OAuth funcionando.

***

## SEMANA 8 — Deploy Staging + Ajustes

**Equipo: DevOps + Backend**

- [ ] Dockerfile actualizado para NestJS (multi-stage, node 20-alpine)
- [ ] Docker Compose con Redis + PostgreSQL + NestJS worker
- [ ] Variables de entorno completas en Easypanel staging
- [ ] Deploy en staging (Easypanel)
- [ ] Frontend Next.js apuntando a staging backend
- [ ] Smoke tests completos en staging
- [ ] Revisión de logs en staging (Winston → JSON structured)
- [ ] Ajustes de performance basados en load test

**Criterio de salida:** Staging estable 48h sin crashes.

***

## SEMANA 9 — Deploy Producción

**Equipo: DevOps + Backend**

- [ ] Blue-green deploy: nuevo contenedor NestJS sin bajar Express
- [ ] Verificar que PostgreSQL (mismo schema) responde correctamente al nuevo backend
- [ ] Switch de tráfico gradual: 10% → 50% → 100%
- [ ] Monitoreo 72h: logs, Redis memory, BullMQ queue depth
- [ ] Rollback plan documentado y testeado en staging
- [ ] Deprecar contenedor Express

**Criterio de salida:** 72h sin incidentes en producción.

***

## Hitos críticos (go/no-go)

| Hito                        | Semana | Criterio                                 |
| --------------------------- | ------ | ---------------------------------------- |
| NestJS arranca + DB conecta | 1      | `GET /health → { db: ok }`               |
| Auth funciona               | 3      | JWT válido, roles bloquean correctamente |
| Meta OAuth completo         | 4      | Vincular cuenta → sync → datos en DB     |
| Todas las rutas migradas    | 5      | 0 endpoints faltantes vs Express         |
| QA sin regresiones          | 7      | 0 bugs P0/P1 abiertos                    |
| Staging estable             | 8      | 48h sin crashes                          |
| Producción estable          | 9      | 72h sin incidentes                       |

