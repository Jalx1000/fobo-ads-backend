# Plan: Mapa de Calor Geográfico + Filtro por Dispositivo
## Feature 09 — Análisis geográfico y por dispositivo en el dashboard de Ads

---

## Diagnóstico del codebase actual

### Backend

**Modelo `Metric` (schema.prisma):**
- NO tiene campo `country` ni `region`.
- NO tiene campo `device_platform`.
- La constraint unique es: `(source, platform, client, date, campaign, adset, ad, ad_id)`.
- La API ya hace breakdowns por `publisher_platform` en Meta (en `meta.service.ts` línea 221).
- No hay breakdowns por país ni por dispositivo en la ETL actual.

**Módulo metrics:**
- `metrics.repository.ts` — queries read-only, sin soporte para filtro por dispositivo ni agrupación por país.
- `metrics.service.ts` — thin wrapper sobre el repository.
- `metrics.controller.ts` — expone: `GET /metrics`, `GET /metrics/summary`, `GET /metrics/organic`, `GET /metrics/posts`, `GET /metrics/clients`, `GET /metrics/report`.

### Frontend

**Vista analytics** (`src/app/[language]/(app)/analytics/page-content.tsx`):
- Es la vista de **Google Analytics** (GA4), NO de Meta/TikTok Ads.
- Filtros actuales: client, start, end (fechas). Sin filtro de plataforma ni dispositivo.
- Sin librerías de mapas ni charts instaladas (no hay recharts, leaflet, d3, mapbox en package.json).
- Stack UI: Material UI (MUI v6 Grid2 con `size` prop).

**Vistas de Ads** (Meta/TikTok): no existe una vista unificada "Ads analytics" aparte del dashboard general.

---

## Decisión arquitectónica

Las features se implementan en dos niveles:

### Feature A: Mapa de calor geográfico

**Fuente de datos:** Meta Ads API soporta `breakdown=country` que devuelve métricas por código de país (ISO 3166-1 alpha-2).

**Decisión:** 
1. Agregar campos `country` y `device_platform` al modelo `Metric` (nullable, para no romper datos históricos).
2. Modificar la ETL de Meta para usar breakdowns `country,device_platform` en lugar de solo `publisher_platform`.
3. Actualizar el unique constraint para incluir `country` y `device_platform`.
4. Nuevo endpoint: `GET /metrics/by-country?client=&source=&platform=&start=&end=` — retorna suma de KPIs agrupada por país.
5. Nuevo endpoint: `GET /metrics/by-device?client=&source=&platform=&country=&start=&end=` — retorna suma de KPIs agrupada por device_platform.

**Librería de mapa:** usar `react-simple-maps` (lightweight, SVG, sin tiles, zero auth). Alternativa: `recharts` + tabla si se prefiere evitar la librería de mapas por ahora.
→ Decisión: instalar `react-simple-maps` y `d3-scale` solo en el frontend. No requiere servidor de tiles.

**Visualización:** Card grande con mapa SVG del mundo. Color más oscuro = mayor valor de la métrica seleccionada. Selector de métrica (impressions/clicks/spend/reach). Tooltip al hover mostrando país + valor.

### Feature B: Filtro por tipo de dispositivo

**Decisión:**
- El campo `device_platform` en la DB almacenará los valores que devuelve Meta: `mobile`, `desktop`, `connected_tv`, `unknown_devices`.
- TikTok Marketing API también soporta breakdown por dispositivo pero con valores distintos.
- El filtro en UI será un `Select` con opciones: Todos, Mobile, Desktop, Connected TV.
- Se pasa como query param `device` al endpoint `/metrics` y `/metrics/summary`.

---

## Cambios por capa

### Backend (agente backend)

1. **Schema Prisma:**
   - Agregar `country String? @default("")` al modelo `Metric`.
   - Agregar `device_platform String? @default("")` al modelo `Metric`.
   - Actualizar unique constraint para incluir ambos campos: `(source, platform, client, date, campaign, adset, ad, ad_id, country, device_platform)`.
   - Migración: `npx prisma migrate dev --name add_country_device_to_metrics`.

2. **ETL Meta (`meta.service.ts` y `meta.transformer.ts`):**
   - Cambiar `breakdowns: 'publisher_platform'` → `breakdowns: 'country,device_platform'`.
   - El transformer extrae `country` y `device_platform` del response de Meta.
   - El repository upserta con los nuevos campos.

3. **Repository (`metrics.repository.ts`):**
   - `getMetrics()` → aceptar filtro `device_platform?`.
   - `getSummary()` → aceptar filtro `device_platform?`.
   - Nuevo método `getByCountry(filters)` → `groupBy(['country'])` con `_sum` de KPIs. Excluye rows con country vacío.
   - Nuevo método `getByDevice(filters)` → `groupBy(['device_platform'])` con `_sum` de KPIs.

4. **Service (`metrics.service.ts`):**
   - Pasar `device_platform` a repository en `getMetrics` y `getSummary`.
   - Agregar métodos `getByCountry` y `getByDevice`.

5. **Controller (`metrics.controller.ts`):**
   - Leer param `device` de query en `getMetrics` y `getSummary`.
   - Nuevos handlers: `getByCountry` y `getByDevice`.

6. **Router:** registrar `GET /metrics/by-country` y `GET /metrics/by-device`.

### Frontend (agente frontend)

**Vista a modificar:** El mapa y filtro de dispositivo van en la vista del dashboard de Ads. Dado que no existe una vista "Ads analytics" unificada separada, se añade a `/dashboard` O se crea una nueva ruta `/metrics` si ya existe. Revisar el layout del (app) para determinar la ubicación correcta.

1. **Servicio API:** crear `src/services/api/services/ads-metrics.ts` con hooks para `getByCountry` y `getByDevice`.

2. **Componente `WorldHeatMap`:**
   - Instalar `react-simple-maps` y `d3-scale` (o `d3-color`).
   - Card MUI con selector de métrica (impressions, clicks, spend, reach).
   - SVG mapa mundial, colores de blanco a azul/naranja según valor.
   - Tooltip con nombre del país y valor.
   - Skeleton mientras carga.

3. **Componente `DeviceFilter`:**
   - `Select` MUI con opciones: Todos / Mobile / Desktop / Connected TV.
   - Se integra en la barra de filtros existente de la vista que consuma estas métricas.

4. **Integración en página:**
   - Añadir `DeviceFilter` a la barra de filtros del dashboard de Ads.
   - Añadir `WorldHeatMap` como card debajo de las métricas KPI.

### UX/UI (agente uiux)

- Definir paleta de colores para el heatmap (coherente con la paleta MUI del proyecto).
- Especificar layout del mapa: ancho completo o 2/3 del ancho con tabla de top países al costado.
- Especificar comportamiento del tooltip.
- Especificar estados: loading, empty (sin datos geográficos), error.

---

## Constraint crítico: backward compatibility

- Los campos `country` y `device_platform` son nullable con default `""`.
- Los datos históricos ya sincronizados tendrán `country=""` y `device_platform=""`.
- El endpoint `by-country` filtra out las rows con `country=""` antes de agrupar.
- Los filtros en `getMetrics` son opcionales — si no se pasa `device`, no filtra.

---

## Orden de ejecución

1. Backend: migración + ETL + endpoints.
2. Frontend: servicio API + componentes + integración.
3. UX: revisión visual final.

---

## Riesgo: cambio en breakdowns de Meta

Cambiar de `publisher_platform` a `country,device_platform` modifica la granularidad de los datos. Los datos existentes tendrán breakdown por plataforma, los nuevos por país+dispositivo. Para evitar datos mixtos incoherentes:
- Los campos `country` y `device_platform` son adicionales; el campo `platform` sigue siendo el publisher_platform extraído de otro campo del response.
- Revisar si Meta devuelve `publisher_platform` junto con `country,device_platform` en el mismo breakdown. Si no lo permite (Meta solo permite un breakdown por llamada), hacer DOS llamadas: una por publisher_platform (existente) y una nueva por country (para el mapa). La llamada por device se puede combinar con country.

**Decisión final sobre breakdowns:** Hacer una llamada adicional al ETL de Meta con `breakdowns: 'country'` para obtener datos geográficos, y guardarlos en una tabla separada `MetricGeo` para evitar explotar la tabla principal. Esto mantiene limpio el modelo existente.

→ **Alternativa más simple y segura:** Nueva tabla `MetricGeo` con campos: `(source, client, date, country, impressions, clicks, spend, reach)`. ETL Meta hace llamada adicional con breakdown=country. Endpoint `/metrics/by-country` lee de `MetricGeo`. Esto no toca la constraint única de `Metric` ni el ETL existente de forma disruptiva.

**Decisión adoptada: tabla `MetricGeo` separada.**

Para dispositivos: similar, nueva tabla `MetricDevice` o se combina como `breakdown: 'device_platform'` en la misma llamada del geo (Meta permite combinar hasta 2 breakdowns).
→ Usar `breakdowns: 'country,device_platform'` en la llamada adicional → tabla `MetricGeo` con campo `device_platform`.

---

## Schema final propuesto

```prisma
model MetricGeo {
  id              String   @id @default(uuid())
  source          String   // 'meta', 'tiktok'
  client          String
  date            String   // 'YYYY-MM-DD'
  country         String   // ISO 3166-1 alpha-2, e.g. 'MX', 'US'
  device_platform String   @default("all") // 'mobile', 'desktop', 'connected_tv', 'all'
  impressions     Int      @default(0)
  reach           Int      @default(0)
  clicks          Int      @default(0)
  spend           Float    @default(0)
  createdAt       DateTime @default(now()) @map("created_at")

  @@unique([source, client, date, country, device_platform], name: "metric_geo_unique")
  @@index([client, date])
  @@map("metric_geo")
}
```

Endpoints:
- `GET /metrics/geo?client=&source=&start=&end=&device=` → agrupado por país (suma de KPIs).
- `GET /metrics/devices?client=&source=&start=&end=` → agrupado por device_platform.
