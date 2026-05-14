# FOBO Ads — Migración a NestJS SaaS
**Fecha de planificación:** 2026-05-14  
**Estado:** EN PLANIFICACIÓN — no codificar hasta aprobación

## Índice de documentos

| # | Documento | Contenido |
|---|-----------|-----------|
| 00 | `00_overview.md` | Este archivo — resumen ejecutivo e índice |
| 01 | `01_arquitectura.md` | Stack, capas, decisiones técnicas |
| 02 | `02_auth_login_roles.md` | Sistema de login (email/password) + JWT + roles |
| 03 | `03_social_linking.md` | Vinculación OAuth de redes sociales (Meta, TikTok, Google) |
| 04 | `04_queues_cache.md` | BullMQ queues + Redis cache |
| 05 | `05_modulos_negocio.md` | Migración módulo a módulo |
| 06 | `06_cronograma.md` | Fases, semanas, equipos y criterios de salida |
| 07 | `07_infra_devops.md` | Docker, variables de entorno, Easypanel |
| 08 | `08_seguridad.md` | Guards, throttling, API keys, audit log |
| 09 | `09_branching_versionado.md` | Estrategia de ramas, SemVer, Conventional Commits, PR template, CHANGELOG |

---

## Resumen ejecutivo

### Problema actual
- Backend Express 5 sin DI real — controladores instanciados manualmente
- Syncs de Meta/TikTok/Google son llamadas HTTP síncronas directas (timeout = crash)
- Sin caché — cada request golpea PostgreSQL en frío
- Sin sistema de usuarios — cualquiera con acceso a la URL puede disparar syncs
- Sin roles — no hay diferencia entre admin y viewer
- Las redes sociales se vinculan en el mismo proceso HTTP que sirve el dashboard

### Objetivo
Convertir FOBO Ads en una plataforma SaaS estable con:
1. **Login propio** (email + password) con JWT y roles (`admin`, `manager`, `viewer`)
2. **Vinculación de redes sociales desacoplada del login** — OAuth por SDK de cada plataforma, guardada en DB por marca
3. **Cola de trabajos (BullMQ)** — todos los syncs son jobs asíncronos, no requests HTTP
4. **Caché Redis** — endpoints de lectura cacheados por TTL
5. **NestJS** como framework con DI, módulos, guards e interceptors

### Lo que NO cambia
- Base de datos PostgreSQL — mismo schema Prisma (se extiende, no se reemplaza)
- Lógica ETL de transformación — los `transformer.ts` se portan sin cambios
- Repositorios Prisma — se convierten en `@Injectable()` sin cambiar queries
- API pública — mismas rutas REST para el frontend Next.js

---

## Principio clave de diseño

```
LOGIN PROPIO (email/pass)          VINCULACIÓN DE REDES SOCIALES
        ↓                                      ↓
   JWT del usuario              OAuth SDK de cada plataforma
   Roles en DB                  Tokens guardados por Marca/Brand
   Guards en endpoints          Reconexión independiente del login
        ↓                                      ↓
   ¿Quién puede ver qué?        ¿Qué cuenta de Meta/TikTok/Google
   ¿Quién puede syncronizar?     está vinculada a qué Brand?
```

Estas son **dos capas completamente separadas**. Un usuario puede tener rol `viewer` y ver métricas sin tener ningún acceso OAuth a las plataformas. Un `admin` vincula las cuentas sociales de un cliente sin que eso afecte su sesión de login.
