# 09 — Estrategia de Ramas, Versionado y Estado del Proyecto

## Principios

1. **Nunca romper `main`** — Express en producción sigue funcionando en todo momento
2. **Cada semana = una rama integrable** — no se mergea a `nestjs/migration` sin criterio de salida cumplido
3. **Versionado semántico estricto** — el estado del proyecto siempre es legible desde el tag de git
4. **CHANGELOG como contrato** — cada merge documenta qué entró, qué se rompió, qué falta

---

## Árbol de ramas

```
main                          ← Producción estable (Express hoy, NestJS cuando pase QA completo)
  │
  └── dev                     ← Integración general del proyecto
        │
        └── nestjs/migration  ← Rama base de TODA la migración NestJS
              │                  (se mergea a dev solo al llegar a RC)
              │
              ├── nestjs/w1/infra-scaffold
              ├── nestjs/w2/core-module
              ├── nestjs/w3/auth-users
              ├── nestjs/w3/brands-metrics
              ├── nestjs/w4/meta-complete
              ├── nestjs/w4/tiktok-auth
              ├── nestjs/w5/google-posts
              ├── nestjs/w5/reports-scheduler
              ├── nestjs/w6/security
              └── nestjs/w7/qa-fixes        ← hotfixes de QA
```

### Reglas de merge

| Desde | Hacia | Condición |
|---|---|---|
| `nestjs/w1/*` | `nestjs/migration` | Criterio de salida semana 1 cumplido + revisión de código |
| `nestjs/w2/*` | `nestjs/migration` | Criterio de salida semana 2 cumplido + revisión de código |
| ... | ... | ... |
| `nestjs/migration` | `dev` | QA completo (semana 7), 0 bugs P0/P1 abiertos |
| `dev` | `main` | Staging estable 48h, aprobación explícita |

**Nunca** mergear directamente `nestjs/w*/` → `dev` → `main` saltando `nestjs/migration`.

---

## Versionado semántico (SemVer + pre-release)

### Estado actual
```
Express backend: v1.x.x  (se mantiene en main, recibe solo hotfixes críticos)
```

### Progresión NestJS

| Fase | Tag | Descripción |
|---|---|---|
| Semana 1 — Scaffold | `v2.0.0-alpha.1` | NestJS arranca, conecta DB, health check |
| Semana 2 — Core | `v2.0.0-alpha.2` | Guards, cache, queues, config |
| Semana 3 — Auth | `v2.0.0-beta.1` | Login, JWT, roles funcionando |
| Semana 4 — Meta+TikTok | `v2.0.0-beta.2` | OAuth flows + BullMQ syncs |
| Semana 5 — Google+Reports | `v2.0.0-beta.3` | Todos los módulos migrados |
| Semana 6 — Seguridad | `v2.0.0-rc.1` | OWASP checklist, rate limit, helmet |
| Semana 7 — QA OK | `v2.0.0-rc.2` | 0 regresiones, load test pasado |
| Semana 8 — Staging OK | `v2.0.0-rc.3` | 48h staging estable |
| Semana 9 — Producción | `v2.0.0` | Release oficial |

### Convención de tags
```bash
# Crear tag al completar criterio de salida de cada semana
git tag -a v2.0.0-alpha.1 -m "feat: NestJS scaffold + PrismaService + health check"
git push origin v2.0.0-alpha.1

# Hotfix en Express (rama main) durante la migración
git tag -a v1.4.2 -m "fix: meta pagination bug"
```

---

## Convención de commits (Conventional Commits)

Formato: `<type>(<scope>): <description>`

### Types permitidos
| Type | Cuándo usarlo |
|---|---|
| `feat` | Nueva funcionalidad |
| `fix` | Bug fix |
| `refactor` | Refactor sin cambio de comportamiento |
| `chore` | Configuración, dependencias, scripts |
| `test` | Tests únicamente |
| `docs` | Documentación |
| `perf` | Mejora de performance |
| `ci` | Cambios en CI/CD |

### Scopes del proyecto
```
core, auth, users, brands, metrics
meta, meta-auth, meta-metrics, meta-bm
tiktok, tiktok-auth, tiktok-business, tiktok-business-metrics
google, google-metrics
posts, reports, scheduler
infra, docker, prisma, cache, queues
```

### Ejemplos
```
feat(auth): add JWT refresh token rotation
feat(meta-metrics): enqueue sync via BullMQ instead of direct HTTP call
fix(tiktok-auth): handle expired QR code gracefully
refactor(core): extract BrandAccessInterceptor to shared guards
chore(prisma): add User, UserSession, UserBrandAccess models
perf(metrics): add Redis cache to GET /metrics with 5min TTL
test(auth): add integration tests for login and 401/403 flows
```

---

## Workflow por feature (paso a paso)

```bash
# 1. Siempre partir desde nestjs/migration actualizado
git checkout nestjs/migration
git pull origin nestjs/migration

# 2. Crear rama de feature con nombre estándar
git checkout -b nestjs/w3/auth-users

# 3. Desarrollar con commits atómicos
git commit -m "chore(prisma): add User UserSession UserBrandAccess models"
git commit -m "feat(auth): implement login endpoint with bcrypt + JWT"
git commit -m "feat(auth): add JWT refresh token rotation"
git commit -m "feat(users): add CRUD endpoints for super_admin"
git commit -m "test(auth): add integration tests login/refresh/logout"

# 4. Antes de PR: rebase sobre nestjs/migration (no merge)
git fetch origin
git rebase origin/nestjs/migration

# 5. Abrir Pull Request: nestjs/w3/auth-users → nestjs/migration
# Título: "feat(auth): login system with JWT + roles [S3-Dev1]"
# Body: checklist del criterio de salida de la semana

# 6. Code review mínimo: 1 revisor
# 7. Squash & merge solo si el PR tiene más de 10 commits
#    (preservar commits atómicos para trazabilidad)

# 8. Tag al completar la semana
git tag -a v2.0.0-beta.1 -m "feat(auth): JWT login + roles + UserBrandAccess"
git push origin v2.0.0-beta.1
```

---

## Estado del proyecto — Migration Tracker

Archivo `MIGRATION_STATUS.md` en la raíz del repo, actualizado en cada merge:

```markdown
# Migration Status — FOBO Ads NestJS

**Versión actual Express (producción):** v1.x.x
**Versión actual NestJS (en desarrollo):** v2.0.0-alpha.1
**Rama activa:** nestjs/w2/core-module
**Última actualización:** 2026-05-14

## Progreso por semana

| Semana | Rama | Estado | Tag | Fecha |
|--------|------|--------|-----|-------|
| S1 — Scaffold | nestjs/w1/infra-scaffold | ✅ Completado | v2.0.0-alpha.1 | - |
| S2 — Core Module | nestjs/w2/core-module | 🔄 En progreso | - | - |
| S3 — Auth + Users | nestjs/w3/auth-users | ⏳ Pendiente | - | - |
| S3 — Brands + Metrics | nestjs/w3/brands-metrics | ⏳ Pendiente | - | - |
| S4 — Meta | nestjs/w4/meta-complete | ⏳ Pendiente | - | - |
| S4 — TikTok | nestjs/w4/tiktok-auth | ⏳ Pendiente | - | - |
| S5 — Google + Posts | nestjs/w5/google-posts | ⏳ Pendiente | - | - |
| S5 — Reports + Scheduler | nestjs/w5/reports-scheduler | ⏳ Pendiente | - | - |
| S6 — Seguridad | nestjs/w6/security | ⏳ Pendiente | - | - |
| S7 — QA | nestjs/w7/qa-fixes | ⏳ Pendiente | - | - |

## Estado de módulos NestJS

| Módulo | Migrado | Tests | Cache | Queue | Roles |
|--------|---------|-------|-------|-------|-------|
| Core/Infra | ⏳ | - | - | - | - |
| Auth | ⏳ | - | - | - | - |
| Users | ⏳ | - | - | - | - |
| Brands | ⏳ | - | ⏳ | - | ⏳ |
| Metrics | ⏳ | - | ⏳ | - | ⏳ |
| Meta Auth | ⏳ | - | - | - | ⏳ |
| Meta Metrics | ⏳ | - | ⏳ | ⏳ | ⏳ |
| TikTok Auth | ⏳ | - | - | - | ⏳ |
| TikTok Organic | ⏳ | - | ⏳ | - | ⏳ |
| TikTok Business | ⏳ | - | ⏳ | ⏳ | ⏳ |
| Google Auth | ⏳ | - | - | - | ⏳ |
| Google Metrics | ⏳ | - | ⏳ | ⏳ | ⏳ |
| Posts | ⏳ | - | - | ⏳ | ⏳ |
| Reports | ⏳ | - | ⏳ | - | ⏳ |
| Scheduler | ⏳ | - | - | - | - |
| Accounts | ⏳ | - | ⏳ | ⏳ | ⏳ |

Leyenda: ✅ Completado | 🔄 En progreso | ⏳ Pendiente | ❌ Bloqueado
```

---

## Pull Request Template

Crear `.github/pull_request_template.md`:

```markdown
## Descripción
<!-- Qué hace este PR y por qué -->

## Semana del cronograma
<!-- S1 / S2 / S3-Dev1 / S3-Dev2 / etc. -->

## Checklist de criterio de salida

- [ ] Funcionalidad implementada según planning/11_nestjs_migration_saas/0X_...md
- [ ] `npm run build` sin errores de TypeScript
- [ ] Guards correctos: @UseGuards + @Roles donde corresponde
- [ ] @Public() explícito en callbacks OAuth si aplica
- [ ] Caché agregada con TTL correcto si es GET de lectura
- [ ] Queue configurada si es operación ETL externa
- [ ] Sin tokens/secrets en logs
- [ ] MIGRATION_STATUS.md actualizado
- [ ] Tag creado si completa una semana entera

## Módulos afectados
<!-- lista de módulos que cambia este PR -->

## Cómo testear
<!-- pasos concretos para verificar que funciona -->

## Breaking changes
<!-- Si cambia contratos de API que el frontend consume -->
```

---

## CHANGELOG

Archivo `CHANGELOG.md` en la raíz, actualizado en cada tag:

```markdown
# Changelog — FOBO Ads Backend

## [2.0.0-alpha.1] — YYYY-MM-DD
### Added
- NestJS scaffold en /nest con strict TypeScript
- PrismaService como @Injectable() con OnModuleInit
- GET /health con status de DB y Redis
- Estructura de carpetas enterprise: core/, modules/

## [1.4.x] — YYYY-MM-DD (Express — rama main)
### Fixed
- ...
```

---

## Hotfixes en Express durante la migración

Si hay un bug crítico en producción (Express) mientras se migra:

```bash
# 1. Partir de main
git checkout main
git checkout -b hotfix/v1.x.x-descripcion

# 2. Fix mínimo, sin refactors
git commit -m "fix(meta): handle null ad_account_id in transformer"

# 3. PR → main (review rápido)
# 4. Tag
git tag -a v1.4.2 -m "fix: ..."
git push origin main --tags

# 5. Backport a nestjs/migration para que el fix llegue al nuevo código
git checkout nestjs/migration
git cherry-pick <commit-hash>
```

El backport es obligatorio — si se arregla en Express, se arregla también en NestJS.

---

## Resumen visual del flujo

```
nestjs/w1/infra-scaffold ──┐
nestjs/w2/core-module ─────┤
nestjs/w3/auth-users ──────┤ PRs con criterio
nestjs/w3/brands-metrics ──┤ de salida cumplido
nestjs/w4/meta-complete ───┤        ↓
nestjs/w4/tiktok-auth ─────┤  nestjs/migration
nestjs/w5/google-posts ────┤  (rama larga, ~9 semanas)
nestjs/w5/reports-schd ────┤        │
nestjs/w6/security ────────┘        │ QA OK + staging 48h
nestjs/w7/qa-fixes ──────────────── ↓
                                    dev
                                     │ staging estable
                                     │ aprobación explícita
                                     ↓
                                    main  ← v2.0.0 🚀
                                     │
hotfix/v1.x.x ───────────────────── ↑ (solo Express mientras dura migración)
```
