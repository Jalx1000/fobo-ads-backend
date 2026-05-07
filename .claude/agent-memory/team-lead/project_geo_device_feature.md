---
name: Feature 09 - Geo Heatmap + Device Filter
description: Implementacion de mapa de calor geografico y filtro por dispositivo para el dashboard de Ads
type: project
---

Feature implementada en mayo 2026 (Feature 09). Incluye:

- Nueva tabla `MetricGeo` en PostgreSQL (migración `20260507154627_add_metric_geo`).
- ETL Meta: llamada adicional con `breakdowns: 'country,device_platform'` en `fetchAdInsightsGeo`.
- Transformer: `MetaTransformer.transformGeoInsights()` normaliza device_platform (mobile/desktop/connected_tv/unknown).
- Backend nuevos endpoints: `GET /metrics/geo` y `GET /metrics/devices`.
- Frontend nueva ruta `/metrics` con mapa mundial SVG (react-simple-maps) y card de distribución por dispositivo.
- Librería `react-simple-maps` instalada con `--legacy-peer-deps` en el frontend.
- Tipos de `react-simple-maps` declarados manualmente en `src/types/react-simple-maps.d.ts`.

**Why:** El modelo Metric no tenía campos de país/dispositivo. Se decidió tabla separada para no romper la constraint única existente ni el ETL principal.

**How to apply:** Si se quiere agregar TikTok geo, agregar llamada análoga en `tiktok.service.ts` y guardar en MetricGeo con `source: 'tiktok'`.
