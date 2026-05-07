# Frontend — Feature 09: Geo Heatmap + Device Filter

## Contexto

- Frontend: Next.js App Router en `/etc/easypanel/projects/crm/fobo-ads-nextjs/code`
- UI: Material UI v6 (Grid con prop `size`, no `xs/md`)
- La vista `/analytics` es para Google Analytics (GA4). Las features de geo y device van en el **dashboard de Ads** o en una vista nueva.
- No hay librerías de charts/mapas instaladas actualmente.
- La ruta `(app)/dashboard/page-content.tsx` es el dashboard principal con plataformas.

## Decisión de ubicación

Dado que el dashboard principal muestra cards de plataforma (Meta, TikTok, etc.), las nuevas visualizaciones se añaden a la vista de **métricas de Meta** si existe, o se crea una nueva página `/metrics` dentro de `(app)/`. 

Antes de implementar, verificar si existe `(app)/metrics/` o similar. Si no existe, crear `(app)/metrics/page.tsx` y `(app)/metrics/page-content.tsx`.

## Tareas

### 1. Instalar dependencias

```bash
cd /etc/easypanel/projects/crm/fobo-ads-nextjs/code
npm install react-simple-maps
npm install --save-dev @types/react-simple-maps  # si existen
```

Si `@types/react-simple-maps` no existe en npm, la librería ya incluye tipos.

### 2. Servicio API — ads-metrics.ts

Crear `/etc/easypanel/projects/crm/fobo-ads-nextjs/code/src/services/api/services/ads-metrics.ts`:

```typescript
import { useCallback } from "react";
import useFetch from "../use-fetch";
import wrapperFetchJsonResponse from "../wrapper-fetch-json-response";
import { RequestConfigType } from "./types/request-config";

// Tipos de respuesta
export type GeoMetric = {
  country: string;
  impressions: number;
  reach: number;
  clicks: number;
  spend: number;
};

export type DeviceMetric = {
  device: string;
  impressions: number;
  reach: number;
  clicks: number;
  spend: number;
};

// Parámetros de consulta
export type GeoFilters = {
  client?: string;
  source?: string;
  device?: string;
  start?: string;
  end?: string;
};

export type DeviceFilters = {
  client?: string;
  source?: string;
  start?: string;
  end?: string;
};

// Hooks
export function useGetGeoMetricsService() {
  const fetch = useFetch();
  return useCallback(
    (filters: GeoFilters, requestConfig?: RequestConfigType) => {
      const params = new URLSearchParams();
      if (filters.client) params.set("client", filters.client);
      if (filters.source) params.set("source", filters.source);
      if (filters.device) params.set("device", filters.device);
      if (filters.start) params.set("start", filters.start);
      if (filters.end) params.set("end", filters.end);
      return fetch(
        `${process.env.NEXT_PUBLIC_ADS_API_URL}/metrics/geo?${params}`,
        { method: "GET", ...requestConfig }
      ).then(wrapperFetchJsonResponse<GeoMetric[]>);
    },
    [fetch]
  );
}

export function useGetDeviceMetricsService() {
  const fetch = useFetch();
  return useCallback(
    (filters: DeviceFilters, requestConfig?: RequestConfigType) => {
      const params = new URLSearchParams();
      if (filters.client) params.set("client", filters.client);
      if (filters.source) params.set("source", filters.source);
      if (filters.start) params.set("start", filters.start);
      if (filters.end) params.set("end", filters.end);
      return fetch(
        `${process.env.NEXT_PUBLIC_ADS_API_URL}/metrics/devices?${params}`,
        { method: "GET", ...requestConfig }
      ).then(wrapperFetchJsonResponse<DeviceMetric[]>);
    },
    [fetch]
  );
}
```

IMPORTANTE: Revisar cómo `google-analytics.ts` construye la URL de la API para seguir el mismo patrón. La variable de entorno puede ser diferente (puede usar `NEXT_PUBLIC_BACKEND_URL` u otra). Copiar el patrón exacto de ese archivo.

### 3. Componente WorldHeatMap

Crear `/etc/easypanel/projects/crm/fobo-ads-nextjs/code/src/components/ads/WorldHeatMap.tsx`:

```tsx
"use client";
import { useState, useMemo } from "react";
import {
  ComposableMap,
  Geographies,
  Geography,
  ZoomableGroup,
} from "react-simple-maps";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import { GeoMetric } from "@/services/api/services/ads-metrics";

// URL del topojson del mundo (CDN público, no requiere auth)
const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

// Mapeo ISO numeric (topojson) a alpha-2 — necesario porque react-simple-maps
// usa IDs numéricos. Usar una librería o un JSON de mapeo.
// Alternativa más simple: usar el campo properties.iso_a2 que incluye el topojson.

type MetricKey = "impressions" | "reach" | "clicks" | "spend";

type Props = {
  data: GeoMetric[];
  loading: boolean;
};

export default function WorldHeatMap({ data, loading }: Props) {
  const [metric, setMetric] = useState<MetricKey>("impressions");

  const dataMap = useMemo(() => {
    const m: Record<string, number> = {};
    data.forEach((d) => {
      m[d.country.toUpperCase()] = d[metric];
    });
    return m;
  }, [data, metric]);

  const maxValue = useMemo(
    () => Math.max(...Object.values(dataMap), 1),
    [dataMap]
  );

  function getColor(countryCode: string): string {
    const value = dataMap[countryCode] ?? 0;
    if (value === 0) return "#f0f0f0";
    const intensity = value / maxValue;
    // Gradiente: blanco → naranja (coherente con paleta FOBO)
    const r = Math.round(255);
    const g = Math.round(255 - intensity * 140);
    const b = Math.round(255 - intensity * 200);
    return `rgb(${r},${g},${b})`;
  }

  if (loading) {
    return (
      <Card variant="outlined">
        <CardContent>
          <Skeleton variant="text" width="40%" height={32} />
          <Skeleton variant="rectangular" height={300} sx={{ mt: 2 }} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
          <Typography variant="h6" fontWeight={600}>
            Distribución geográfica
          </Typography>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>Métrica</InputLabel>
            <Select
              value={metric}
              label="Métrica"
              onChange={(e) => setMetric(e.target.value as MetricKey)}
            >
              <MenuItem value="impressions">Impresiones</MenuItem>
              <MenuItem value="reach">Alcance</MenuItem>
              <MenuItem value="clicks">Clics</MenuItem>
              <MenuItem value="spend">Inversión ($)</MenuItem>
            </Select>
          </FormControl>
        </Box>

        {data.length === 0 ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: 280 }}>
            <Typography variant="body2" color="text.secondary">
              No hay datos geográficos para el período seleccionado.
            </Typography>
          </Box>
        ) : (
          <ComposableMap projectionConfig={{ scale: 147 }} height={280}>
            <ZoomableGroup>
              <Geographies geography={GEO_URL}>
                {({ geographies }) =>
                  geographies.map((geo) => {
                    // El campo iso_a2 está en properties del topojson world-atlas
                    const countryCode = geo.properties.iso_a2 ?? "";
                    const value = dataMap[countryCode] ?? 0;
                    return (
                      <Tooltip
                        key={geo.rsmKey}
                        title={`${geo.properties.name}: ${value.toLocaleString()}`}
                        placement="top"
                        arrow
                      >
                        <Geography
                          geography={geo}
                          fill={getColor(countryCode)}
                          stroke="#FFFFFF"
                          strokeWidth={0.5}
                          style={{
                            default: { outline: "none" },
                            hover: { outline: "none", opacity: 0.8 },
                            pressed: { outline: "none" },
                          }}
                        />
                      </Tooltip>
                    );
                  })
                }
              </Geographies>
            </ZoomableGroup>
          </ComposableMap>
        )}

        {/* Top 5 países tabla */}
        {data.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              Top países
            </Typography>
            {data.slice(0, 5).map((d) => (
              <Box key={d.country} sx={{ display: "flex", justifyContent: "space-between", py: 0.5 }}>
                <Typography variant="body2">{d.country}</Typography>
                <Typography variant="body2" fontWeight={600}>
                  {d[metric].toLocaleString()}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
```

NOTA sobre el topojson: `world-atlas@2` usa IDs numéricos (ISO 3166-1 numeric) en `geo.id`, pero también incluye `geo.properties.name`. El campo `iso_a2` puede no existir. Alternativa: usar el topojson de Natural Earth que incluye `iso_a2`. URL alternativa:
```
https://raw.githubusercontent.com/holtzy/D3-graph-gallery/master/DATA/world.geojson
```
Este GeoJSON tiene `properties.name` pero no `iso_a2`. En ese caso, crear un mapa de nombre → código ISO para hacer el matching.

Decisión: usar el topojson de `react-simple-maps` que viene con el paquete (`/node_modules/react-simple-maps/dist/...`) o el que recomienda la documentación oficial. Ver la doc en https://react-simple-maps.io/examples/world-100m/.

### 4. Componente DeviceFilter

Crear `/etc/easypanel/projects/crm/fobo-ads-nextjs/code/src/components/ads/DeviceFilter.tsx`:

```tsx
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";

const DEVICE_OPTIONS = [
  { value: "all", label: "Todos los dispositivos" },
  { value: "mobile", label: "Mobile" },
  { value: "desktop", label: "Desktop" },
  { value: "connected_tv", label: "Connected TV" },
  { value: "unknown", label: "Desconocido" },
];

type Props = {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
};

export default function DeviceFilter({ value, onChange, disabled }: Props) {
  return (
    <FormControl size="small" sx={{ minWidth: 200 }} disabled={disabled}>
      <InputLabel>Dispositivo</InputLabel>
      <Select
        value={value}
        label="Dispositivo"
        onChange={(e) => onChange(e.target.value)}
      >
        {DEVICE_OPTIONS.map((opt) => (
          <MenuItem key={opt.value} value={opt.value}>
            {opt.label}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
```

### 5. Integración en página

La ubicación exacta depende de si existe una vista de métricas de Ads. Verificar:
- `/etc/easypanel/projects/crm/fobo-ads-nextjs/code/src/app/[language]/(app)/` — listar carpetas.
- Si existe `metrics/`, añadir ahí. Si no, crear `metrics/page.tsx` y `metrics/page-content.tsx`.

El `page-content.tsx` de métricas de Ads debe:
1. Tener estado `device` (string, default `"all"`).
2. Incluir `DeviceFilter` en la barra de filtros.
3. Hacer fetch a `/metrics/geo` y `/metrics/devices` con los filtros seleccionados.
4. Renderizar `WorldHeatMap` con los datos de geo.
5. Renderizar una card de distribución por dispositivo (barras simples con Box MUI, sin librería extra).

### 6. Sidebar / navegación

Si se crea la nueva ruta `/metrics`, agregarla al sidebar. Buscar `sidebar-drawer.tsx` o el componente de navegación lateral y añadir el ítem. Usar un ícono relevante de `@mui/icons-material` (e.g. `BarChartIcon`, `InsightsIcon`).

## Patrones de código a seguir

- Todos los componentes con hooks de cliente llevan `"use client"` al principio.
- Seguir el patrón de `FetchState = "idle" | "loading" | "success" | "error" | "empty"` como en `analytics/page-content.tsx`.
- `withPageRequiredAuth` como HOC en el export default del page-content.
- Grid usa `size={{ xs: 12, sm: 6, md: 4 }}` (MUI v6 Grid2).
- Skeletons para estados de carga.

## Variables de entorno

Verificar qué variable de entorno usa el frontend para apuntar al backend de Ads. En `google-analytics.ts` está el patrón. Puede ser `NEXT_PUBLIC_BACKEND_URL` o `NEXT_PUBLIC_ADS_API_URL`. Usar la misma.
