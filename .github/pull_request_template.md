## Descripción
<!-- Qué hace este PR y por qué. Una línea es suficiente si es obvio. -->

## Semana / contexto del cronograma
<!-- Ej: S3-Dev1 (Auth + Users) | S4-Dev2 (TikTok) | Hotfix Express v1.x.x -->

---

## Checklist general

- [ ] `npm run build` sin errores TypeScript
- [ ] `git rebase origin/nestjs/migration` hecho antes de abrir el PR

## Checklist NestJS (solo PRs de migración)

- [ ] `@Injectable()` en todos los services y repositories del módulo
- [ ] `@UseGuards(JwtAuthGuard)` o `@Public()` explícito en cada endpoint
- [ ] `@Roles(...)` aplicado donde corresponde según la matriz de permisos
- [ ] `@UseInterceptors(CacheInterceptor)` + `@CacheTTL()` en GETs de lectura
- [ ] BullMQ processor implementado si hay operaciones ETL externas
- [ ] Callbacks OAuth marcados con `@Public()`
- [ ] Sin tokens, passwords ni secrets en logs
- [ ] DTOs con `class-validator` en todos los inputs del controller
- [ ] `MIGRATION_STATUS.md` actualizado con el estado del módulo

## Módulos afectados
<!-- Lista de módulos que toca este PR -->

## Cómo testear
<!-- Pasos concretos. Ej: "1. POST /auth/login con body {...} → esperar 200 con accessToken" -->

## Breaking changes para el frontend
<!-- Si cambia un contrato de API que Next.js consume, describir aquí -->

## Tag a crear si completa una semana
<!-- Ej: v2.0.0-beta.1 al completar S3 -->
