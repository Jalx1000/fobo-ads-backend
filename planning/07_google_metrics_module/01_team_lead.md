# 07 — Módulo `google-metrics` dedicado

**Owner:** team-lead
**Estado:** Planning
**Fecha:** 2026-05-07

---

## 1. Contexto

Hoy las métricas de Google Analytics 4 se persisten en la tabla `Metric` (compartida con Meta y TikTok Ads) usando un mapeo "sucio" donde campos publicitarios se reutilizan para datos de tráfico web:

| Campo `Metric` | Significado real GA4 |
|---|---|
| `clicks` | sessions |
| `reach` | activeUsers |
| `impressions` | screenPageViews |
| `engagements` | newUsers |
| `ctr` | bounceRate |
| `cost_per_result` | avgSessionDuration |
| `conversions` | keyEvents |
| `cpm` | eventCount |
| `spend` | totalRevenue |

### Problemas que esto causa

1. **Bug del filtro `type='ad'`** — `metrics.repository.ts` tuvo que añadir un caso especial `if (platform !== 'google_analytics')` porque GA4 usa `type='web'`. Cualquier consulta agregada (reportes, dashboards de marca) tiene que recordar excluir o incluir GA4 manualmente.
2. **Semántica corrupta** — agregar `Metric.spend` ya no significa "gasto publicitario" si hay filas GA4 mezcladas (donde `spend` = revenue).
3. **Frontend frágil** — `analytics-view.js` lee `m.cpm` para mostrar "Eventos" y `m.ctr` para "Tasa de Rebote". Cualquier refactor de la tabla `Metric` rompe analytics silenciosamente.
4. **Imposible añadir nuevas métricas GA4** sin pisar campos publicitarios.

### Decisión

Separar GA4 en su propio módulo (`google-metrics`) con su propia tabla (`GoogleAnalyticsMetric`) que use **campos nativos GA4**. El módulo `google/` queda únicamente como capa OAuth.

---

## 2. Decisiones arquitectónicas confirmadas por el usuario

| # | Decisión | Implicación |
|---|---|---|
| D1 | Nueva tabla `GoogleAnalyticsMetric` con campos nativos | Migración Prisma + migración de datos |
| D2 | Migrar datos existentes desde `Metric` y luego eliminarlos | Script idempotente, validación de conteo previo al delete |
| D3 | Nuevo módulo `google-metrics` incluye sync + lectura | El controlador y servicio actuales se mueven y reescriben |
| D4 | Módulo `google/` queda solo con OAuth (`google.auth.*`) | Eliminar `google.controller/service/transformer/repository` |
| D5 | Frontend consume `/google-metrics/...` (no `/metrics?platform=...`) | Refactor de `analytics-view.js` |
| D6 | Eliminar el caso especial `platform !== 'google_analytics'` de `metrics.repository.ts` | Simplificación del módulo metrics |

---

## 3. Mapeo definitivo: GA4 → `GoogleAnalyticsMetric`

| Campo GA4 (API) | Columna nueva | Tipo |
|---|---|---|
| `date` (YYYYMMDD → YYYY-MM-DD) | `date` | `String` |
| `sessionSource` | `session_source` | `String` |
| `sessionMedium` | `session_medium` | `String` |
| (account.property_id) | `property_id` | `String` |
| (account.client) | `client` | `String` |
| `sessions` | `sessions` | `Int` |
| `activeUsers` | `active_users` | `Int` |
| `newUsers` | `new_users` | `Int` |
| `screenPageViews` | `screen_page_views` | `Int` |
| `bounceRate` | `bounce_rate` | `Float` (0–100) |
| `averageSessionDuration` | `avg_session_duration` | `Float` (segundos) |
| `keyEvents` | `key_events` | `Int` |
| `eventCount` | `event_count` | `Int` |
| `totalRevenue` | `total_revenue` | `Float` |

**Unique constraint:** `(property_id, date, session_source, session_medium)`
**Índices:** `(client, date)`, `(property_id, date)`

---

## 4. Fases y dependencias

```
Fase 1 — Schema (backend)
   ↓
Fase 2 — Migración de datos (backend, script one-shot)
   ↓
Fase 3 — Módulo google-metrics (backend)
   ↓
Fase 4 — Endpoints + wiring app.ts (backend)
   ↓
Fase 5 — Limpieza módulo google + metrics.repository (backend)
   ↓
Fase 6 — Refactor analytics-view.js (frontend)
   ↓
Fase 7 — Validación visual (uiux)
```

**Dependencia crítica:** las fases 6 y 7 NO pueden empezar hasta que las fases 3-5 estén desplegadas, porque el frontend dejará de tener datos en `/metrics?platform=google_analytics` después del paso 5.

---

## 5. Plan de migración de datos existentes

Script `scripts/migrate-ga4-to-dedicated-table.ts` (one-shot, eliminable después):

1. `SELECT * FROM metrics WHERE platform='google_analytics'` → contar N
2. Para cada fila, transformar inversamente al nuevo schema (ver mapeo §3)
3. `INSERT` (upsert por unique constraint) en `google_analytics_metrics`
4. Validar: `SELECT COUNT(*) FROM google_analytics_metrics` ≥ N
5. Solo si validación OK: `DELETE FROM metrics WHERE platform='google_analytics'`
6. Log final con conteos antes/después

**Riesgo:** si el script falla a mitad de inserción, los datos en `metrics` siguen intactos (delete está al final). Re-ejecutar es idempotente gracias al upsert.

---

## 6. Checklist de review final

Backend:
- [ ] Tabla `GoogleAnalyticsMetric` creada con campos nativos
- [ ] Migración Prisma aplicada y reflejada en `prisma/schema.prisma`
- [ ] Script de migración ejecutado y validado en producción
- [ ] Datos GA4 eliminados de `metrics`
- [ ] Módulo `src/modules/google-metrics/` con 4 archivos (controller/service/transformer/repository)
- [ ] Endpoints `/google-metrics`, `/google-metrics/summary`, `/google-metrics/sources`, `/google-metrics/sync` funcionando
- [ ] `metrics.repository.ts` sin la condición `if (platform !== 'google_analytics')`
- [ ] Archivos `google.controller/service/transformer/repository.ts` eliminados
- [ ] `app.ts` sin la ruta `/google/sync`, con las nuevas rutas `/google-metrics/...`
- [ ] El módulo `google/` solo contiene archivos `google.auth.*`

Frontend:
- [ ] `analytics-view.js` consume `/google-metrics?property_id=...`
- [ ] Sync llama a `/google-metrics/sync?property_id=...`
- [ ] Cards y tabla muestran los mismos números que antes del refactor

UX:
- [ ] Labels visuales sin cambios (Usuarios Activos, Eventos, Eventos Clave, Sesiones, Vistas, Rebote, Duración, Nuevos Usuarios)
- [ ] Comparativa antes/después de los totales en el dashboard

---

## 7. Riesgos identificados

| Riesgo | Severidad | Mitigación |
|---|---|---|
| Pérdida de datos GA4 históricos en migración | Alta | Validar conteo antes del delete; mantener backup de la tabla `metrics` antes del script |
| Frontend roto entre deploy backend y deploy frontend | Media | Desplegar backend manteniendo temporalmente el endpoint `/metrics?platform=google_analytics` (fallback). Eliminar fallback en deploy posterior. **A confirmar con usuario.** |
| `property_id` no único entre clientes (un mismo property en dos cuentas) | Baja | Es teórico; los GoogleAccount actuales tienen property_id único por cuenta. La unique constraint usa `(property_id, date, source, medium)` — segura. |
| Cambios visuales sutiles por redondeo o tipo de campo | Baja | UX hace comparativa visual antes/después |

---

## 8. Estimación de tareas

- **Backend:** 5 fases, ~8-10 tareas (schema, script migración, 4 archivos del nuevo módulo, limpieza, wiring)
- **Frontend:** 1 archivo (`analytics-view.js`), ~4 cambios puntuales
- **UX:** validación visual, sin implementación

---

## 9. Preguntas abiertas para el usuario

1. **¿Mantener temporalmente el endpoint `/metrics?platform=google_analytics` como fallback** durante la transición de deploy, o hacer hard cut-over (backend + frontend en el mismo deploy)?
2. **¿Borrar el script `scripts/migrate-ga4-to-dedicated-table.ts` después de ejecutarse**, o dejarlo en el repo como referencia histórica?
3. **¿`/google/sync` debe seguir funcionando** (deprecation warning) durante un periodo, o cortar en seco?
