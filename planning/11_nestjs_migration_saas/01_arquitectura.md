# 01 — Arquitectura y Stack Técnico

## Stack definitivo

| Capa | Tecnología | Versión | Razón |
|---|---|---|---|
| Framework | NestJS | 11.x | DI nativo, módulos, guards, interceptors |
| Lenguaje | TypeScript | 5.x strict | Sin cambios |
| ORM | Prisma | 5.x | Ya existe, schema estable, no migrar a TypeORM |
| Base de datos | PostgreSQL | 15+ | Sin cambios |
| Colas | BullMQ | 5.x | Persistencia, retry, concurrencia configurable |
| Caché | Redis + @nestjs/cache-manager | latest | TTL por endpoint, invalidación por evento |
| Scheduler | @nestjs/schedule | 4.x | `@Cron()` declarativos |
| HTTP client | @nestjs/axios | 3.x | Inyectable, misma lógica que axios actual |
| Validación | class-validator + class-transformer | 0.14/0.5 | DTOs con decoradores |
| Config | @nestjs/config + Joi | 4.x | `registerAs()` por dominio |
| Auth propio | @nestjs/jwt + bcryptjs | latest | Login email/pass + refresh tokens |
| Docs | @nestjs/swagger | 11.x | Auto-generado |
| Runtime | Node.js | 20 LTS | Sin cambios |

## Estructura de carpetas objetivo

```
src/
├── main.ts
├── app.module.ts
│
├── core/                              ← Infraestructura compartida
│   ├── database/
│   │   └── prisma.service.ts          ← @Injectable() + OnModuleInit
│   ├── config/
│   │   ├── app.config.ts              ← registerAs('app', ...)
│   │   ├── auth.config.ts             ← registerAs('auth', ...) JWT secrets
│   │   ├── redis.config.ts            ← registerAs('redis', ...)
│   │   ├── meta.config.ts             ← registerAs('meta', ...)
│   │   ├── tiktok.config.ts           ← registerAs('tiktok', ...)
│   │   └── google.config.ts           ← registerAs('google', ...)
│   ├── guards/
│   │   ├── jwt-auth.guard.ts          ← Protege endpoints con JWT
│   │   ├── roles.guard.ts             ← Verifica rol del usuario
│   │   └── api-key.guard.ts           ← Para endpoints de cron/sync internos
│   ├── decorators/
│   │   ├── roles.decorator.ts         ← @Roles('admin', 'manager')
│   │   ├── current-user.decorator.ts  ← @CurrentUser() en controllers
│   │   └── public.decorator.ts        ← @Public() para rutas sin auth
│   ├── interceptors/
│   │   └── transform.interceptor.ts   ← Respuesta unificada { data, meta }
│   ├── filters/
│   │   └── http-exception.filter.ts   ← Error handling global
│   ├── cache/
│   │   └── cache.module.ts            ← CacheModule.registerAsync con Redis
│   └── queues/
│       └── queues.module.ts           ← BullModule.forRootAsync con Redis
│
├── modules/
│   ├── auth/                          ← LOGIN PROPIO (nuevo)
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.repository.ts
│   │   ├── strategies/
│   │   │   ├── jwt.strategy.ts
│   │   │   └── jwt-refresh.strategy.ts
│   │   └── dto/
│   │       ├── login.dto.ts
│   │       ├── register.dto.ts
│   │       └── refresh-token.dto.ts
│   │
│   ├── users/                         ← Gestión de usuarios (nuevo)
│   │   ├── users.module.ts
│   │   ├── users.controller.ts
│   │   ├── users.service.ts
│   │   ├── users.repository.ts
│   │   └── dto/
│   │       ├── create-user.dto.ts
│   │       └── update-user.dto.ts
│   │
│   ├── brands/                        ← Migrado de meta/brands
│   ├── accounts/                      ← Social accounts unificado
│   ├── meta/                          ← Meta OAuth + ETL
│   ├── tiktok/                        ← TikTok Login Kit OAuth
│   ├── tiktok-business/               ← TikTok Business API
│   ├── google/                        ← Google Analytics OAuth
│   ├── metrics/                       ← Read-only queries
│   ├── meta-metrics/                  ← Meta ETL + read
│   ├── tiktok-business-metrics/       ← TikTok Ads ETL + read
│   ├── google-metrics/                ← GA4 ETL + read
│   ├── posts/                         ← Posts orgánicos
│   ├── reports/                       ← Reports + AI analysis
│   └── scheduler/                     ← Crons declarativos centralizados
│       └── sync-scheduler.service.ts
│
└── static/                            ← SPA dashboard (sin cambios)
    └── public/
```

## Patrones establecidos por módulo

Cada módulo de negocio sigue exactamente este patrón:

```
modules/meta/
├── meta.module.ts           ← imports, providers, exports
├── meta.controller.ts       ← @Controller, DTOs, guards, swagger
├── meta.service.ts          ← lógica ETL, llama a API externa
├── meta.repository.ts       ← solo Prisma, sin lógica
├── meta.transformer.ts      ← funciones puras (port directo)
├── meta-sync.processor.ts   ← @Processor('meta.sync') BullMQ
└── dto/
    ├── sync-meta.dto.ts
    └── meta-query.dto.ts
```

## Separación Auth propio vs OAuth de plataformas

```
┌─────────────────────────────────────────────────────────┐
│  CAPA 1: Auth propio FOBO Ads                           │
│  ┌──────────┐    ┌──────────┐    ┌──────────────────┐  │
│  │  /login  │ →  │  JWT     │ →  │  User + Role     │  │
│  │  /register    │  Guard   │    │  en DB           │  │
│  └──────────┘    └──────────┘    └──────────────────┘  │
│  "¿Quién eres tú en FOBO Ads?"                          │
└─────────────────────────────────────────────────────────┘
         ↕ INDEPENDIENTES
┌─────────────────────────────────────────────────────────┐
│  CAPA 2: Vinculación de plataformas (OAuth externo)     │
│  ┌──────────┐    ┌──────────┐    ┌──────────────────┐  │
│  │Meta SDK  │    │TikTok SDK│    │  Google OAuth2   │  │
│  │/meta/auth│    │/tiktok/  │    │  /google/auth    │  │
│  └──────────┘    │  auth    │    └──────────────────┘  │
│                  └──────────┘                           │
│  "¿Qué cuentas de clientes están conectadas?"           │
└─────────────────────────────────────────────────────────┘
```

## Decisiones técnicas importantes

### Prisma se mantiene (NO TypeORM)
El boilerplate de brocoders usa TypeORM. Migrar sería regresión:
- 15+ modelos ya estables en `schema.prisma`
- 70+ upserts que funcionan
- Migrations ya aplicadas en producción
- Prisma tiene mejor DX y tipado que TypeORM

### Sin boilerplate externo
Scaffold limpio con `nest new` + adoptar solo:
- Patrón `registerAs()` para config
- Setup Swagger de main.ts
- `ClassSerializerInterceptor` global

### BullMQ es no negociable
Todos los syncs externos van por cola. Un sync de Meta puede tardar 60s+.
Los endpoints HTTP solo encolan el job y devuelven `{ jobId, status: 'queued' }`.
