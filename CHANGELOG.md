# Changelog — FOBO Ads Backend

Formato basado en [Keep a Changelog](https://keepachangelog.com/es/1.0.0/).  
Este proyecto usa [Semantic Versioning](https://semver.org/lang/es/).

---

## [Unreleased] — NestJS Migration (v2.0.0)

Ver progreso en `MIGRATION_STATUS.md` y planning en `planning/11_nestjs_migration_saas/`.

---

## Express v1.x.x (rama `main` — producción actual)

### [1.5.0] — 2026-05-14
#### Added
- Planning completo de migración a NestJS (`planning/11_nestjs_migration_saas/`)
- `MIGRATION_STATUS.md` para tracking del progreso
- `CHANGELOG.md` inicializado

### [1.4.0] — anterior
#### Added
- AI-powered report analysis con Anthropic SDK
- Dashboard de métricas con KPI grid

### [1.3.0] — anterior
#### Added
- Google Analytics integration (OAuth2 + GA4 metrics ETL)
- Geo metrics y device metrics

### [1.2.0] — anterior
#### Added
- TikTok Business API SDK integration
- TikTok demographic metrics

### [1.1.0] — anterior
#### Added
- Meta OAuth per-brand (MetaAccount, InstagramAccount, MetaAdAccount)
- Meta Business Manager sync

### [1.0.0] — inicial
#### Added
- Express 5 backend con módulos Meta, TikTok, Posts, Metrics
- Prisma + PostgreSQL
- SPA dashboard integrado
