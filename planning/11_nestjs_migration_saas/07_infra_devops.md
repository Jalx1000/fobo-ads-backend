# 07 — Infraestructura y DevOps

## Variables de entorno completas

```env
# ─── App ───────────────────────────────────────────────
NODE_ENV=production
PORT=3000
API_PREFIX=api
APP_NAME=FOBO Ads
FRONTEND_URL=https://app.foboads.com

# ─── Base de datos ─────────────────────────────────────
DATABASE_URL=postgresql://user:pass@host:5432/foboads

# ─── Redis ─────────────────────────────────────────────
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=

# ─── Auth JWT ──────────────────────────────────────────
JWT_SECRET=<mínimo 32 caracteres random>
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=<diferente al JWT_SECRET>
JWT_REFRESH_EXPIRES_IN=30d

# ─── Primer admin (seed en bootstrap) ─────────────────
INITIAL_ADMIN_EMAIL=admin@foboads.com
INITIAL_ADMIN_PASSWORD=<generado en primer deploy>

# ─── Bull Board ────────────────────────────────────────
BULL_BOARD_API_KEY=<random 32 chars>

# ─── Meta ──────────────────────────────────────────────
META_APP_ID=
META_APP_SECRET=
META_REDIRECT_URI=https://api.foboads.com/auth/meta/callback
META_API_VERSION=v25.0
META_ACCESS_TOKEN=
META_BUSINESS_MANAGER_ID=

# ─── TikTok Login Kit ──────────────────────────────────
TIKTOK_CLIENT_KEY=
TIKTOK_CLIENT_SECRET=
TIKTOK_REDIRECT_URI=https://api.foboads.com/auth/callback
TIKTOK_SCOPES=user.info.basic,user.info.stats

# ─── TikTok Business API ───────────────────────────────
TIKTOK_BUSINESS_APP_ID=
TIKTOK_BUSINESS_APP_SECRET=
TIKTOK_BUSINESS_REDIRECT_URI=https://api.foboads.com/auth/tiktok-account-holder/callback

# ─── Google OAuth2 ─────────────────────────────────────
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=https://api.foboads.com/auth/google/analytics/callback

# ─── Anthropic (reports AI) ────────────────────────────
ANTHROPIC_API_KEY=

# ─── Cache TTLs (segundos, con defaults) ───────────────
CACHE_TTL_DEFAULT=300
CACHE_TTL_REPORTS=1800
CACHE_TTL_BRANDS=3600
```

---

## Dockerfile (multi-stage)

```dockerfile
# ── Stage 1: Build ──────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build

# ── Stage 2: Production ─────────────────────────────────
FROM node:20-alpine AS production
WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --only=production

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/public ./public

EXPOSE 3000
CMD ["node", "dist/main.js"]
```

---

## Docker Compose (desarrollo local / Easypanel)

```yaml
version: '3.8'

services:
  api:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://postgres:postgres@db:5432/foboads
      REDIS_HOST: redis
      REDIS_PORT: 6379
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    volumes:
      - ./public:/app/public

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 3
    volumes:
      - redis_data:/data

  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: foboads
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  redis_data:
  postgres_data:
```

---

## Estrategia de deploy en Easypanel

### Configuración de servicios en Easypanel

```
Proyecto: fobo-ads
├── Servicio: api (NestJS) — Puerto 3000
├── Servicio: redis — Puerto 6379 (interno)
└── Base de datos: PostgreSQL (ya existente)
```

### Proceso de deploy sin downtime (blue-green)

```
1. Deploy nuevo contenedor NestJS (sin detener Express)
   └── Easypanel: nuevo servicio api-v2 en puerto 3001

2. Verificar:
   GET api-v2:3001/health → { db: ok, redis: ok }
   Smoke tests básicos

3. Switch gradual (modificar nginx/proxy en Easypanel):
   10% tráfico → api-v2
   Monitorear 1h → OK
   
   50% tráfico → api-v2
   Monitorear 2h → OK
   
   100% tráfico → api-v2

4. Mantener api-v1 (Express) 48h como rollback
5. Deprecar api-v1 si no hay incidentes
```

### Rollback plan

```bash
# Si hay problemas en producción:
# 1. Revertir proxy a api-v1 (Express) en Easypanel → 0 downtime
# 2. Investigar logs de api-v2
# 3. Fix y re-deploy api-v2

# La DB es la misma — no hay rollback de schema necesario
# Redis caché se limpia automáticamente si Redis reinicia
```

---

## Health Check endpoint

```typescript
@Controller('health')
@Public()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRedis() private readonly redis: Redis,
    @InjectQueue('meta.sync') private readonly metaQueue: Queue,
  ) {}

  @Get()
  async check() {
    const [db, cache, queue] = await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`,
      this.redis.ping(),
      this.metaQueue.getJobCounts(),
    ]);

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        db: db.status === 'fulfilled' ? 'ok' : 'error',
        redis: cache.status === 'fulfilled' ? 'ok' : 'error',
        queue: queue.status === 'fulfilled' ? 'ok' : 'error',
      },
    };
  }
}
```

---

## Logging (Winston → NestJS Logger)

```typescript
// main.ts
const logger = WinstonModule.createLogger({
  transports: [
    new winston.transports.Console({
      format: process.env.NODE_ENV === 'production'
        ? winston.format.json()  // JSON estructurado para Easypanel logs
        : winston.format.combine(
            winston.format.colorize(),
            winston.format.simple(),
          ),
    }),
  ],
});

const app = await NestFactory.create(AppModule, { logger });
```

Campos estándar en cada log:
```json
{
  "level": "info",
  "timestamp": "2026-05-14T01:00:00Z",
  "context": "MetaSyncProcessor",
  "message": "Job meta-daily-brand-x completed",
  "jobId": "meta-daily-brand-x-2026-05-13",
  "brandId": "brand-x",
  "duration": 45231
}
```
