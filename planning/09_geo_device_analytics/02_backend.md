# Backend — Feature 09: Geo Heatmap + Device Filter

## Contexto

El modelo `Metric` actual NO tiene campos de país ni dispositivo. Se ha decidido crear una tabla separada `MetricGeo` para almacenar breakdowns geográficos y por dispositivo provenientes de Meta Ads API, sin tocar el modelo `Metric` existente.

## Tareas

### 1. Schema Prisma — nueva tabla `MetricGeo`

Agregar al final de `prisma/schema.prisma`:

```prisma
model MetricGeo {
  id              String   @id @default(uuid())
  source          String   // 'meta', 'tiktok'
  client          String
  date            String   // 'YYYY-MM-DD'
  country         String   // ISO 3166-1 alpha-2, e.g. 'MX', 'US', ''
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

Ejecutar: `npx prisma migrate dev --name add_metric_geo`

### 2. ETL Meta — llamada adicional con breakdown country+device_platform

En `src/modules/meta/meta.service.ts`, agregar un método privado `fetchAdInsightsGeo` que haga una llamada adicional a la API de Meta con:

```
breakdowns: 'country,device_platform'
fields: 'impressions,reach,clicks,spend'
level: 'account'   // usar account level para reducir el volumen de filas
```

Esta llamada se ejecuta DESPUÉS de la llamada principal de `fetchAdInsights`. No reemplaza la llamada existente.

El método debe:
1. Paginar igual que `fetchAdInsights` (seguir `paging.next`).
2. Retornar array de objetos `{ country, device_platform, impressions, reach, clicks, spend, date_start }`.

### 3. Transformer Meta — geo data

En `src/modules/meta/meta.transformer.ts`, agregar función `transformGeoInsights(rawInsights, accountId, clientName, source)`:

- Mapea cada item del array geo a la forma del modelo `MetricGeo`.
- `country` puede venir vacío en Meta si el usuario optó fuera del tracking → usar `""` como valor.
- `device_platform` viene como string de Meta: `mobile_app`, `desktop` → normalizar a `mobile`, `desktop`, `connected_tv`, `unknown`.

Tabla de normalización de device_platform de Meta:
- `mobile_app` → `mobile`
- `mobile_web` → `mobile`
- `desktop` → `desktop`
- `connected_tv` → `connected_tv`
- cualquier otro → `unknown`

### 4. Repository — nuevo MetricGeoRepository

Crear `src/modules/metrics/metrics.geo.repository.ts`:

```typescript
import { prisma } from '../../core/database/prisma.service';

export class MetricGeoRepository {
  static async upsertMany(items: Array<{
    source: string;
    client: string;
    date: string;
    country: string;
    device_platform: string;
    impressions: number;
    reach: number;
    clicks: number;
    spend: number;
  }>) {
    // Batch upserts de 50 en 50
    for (let i = 0; i < items.length; i += 50) {
      const batch = items.slice(i, i + 50);
      await Promise.all(batch.map(item =>
        prisma.metricGeo.upsert({
          where: {
            metric_geo_unique: {
              source: item.source,
              client: item.client,
              date: item.date,
              country: item.country,
              device_platform: item.device_platform,
            }
          },
          update: {
            impressions: item.impressions,
            reach: item.reach,
            clicks: item.clicks,
            spend: item.spend,
          },
          create: item,
        })
      ));
    }
  }

  static async getByCountry(filters: {
    client?: string;
    source?: string;
    device?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { client, source, device, startDate, endDate } = filters;
    const where: any = { NOT: { country: '' } };
    if (client) where.client = client;
    if (source && source !== 'all') where.source = source;
    if (device && device !== 'all') where.device_platform = device;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }
    return prisma.metricGeo.groupBy({
      by: ['country'],
      where,
      _sum: { impressions: true, reach: true, clicks: true, spend: true },
      orderBy: { _sum: { impressions: 'desc' } },
    });
  }

  static async getByDevice(filters: {
    client?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { client, source, startDate, endDate } = filters;
    const where: any = { NOT: { device_platform: 'all' } };
    if (client) where.client = client;
    if (source && source !== 'all') where.source = source;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }
    return prisma.metricGeo.groupBy({
      by: ['device_platform'],
      where,
      _sum: { impressions: true, reach: true, clicks: true, spend: true },
      orderBy: { _sum: { impressions: 'desc' } },
    });
  }
}
```

### 5. Service — MetricsGeoService

Crear `src/modules/metrics/metrics.geo.service.ts`:

```typescript
import { MetricGeoRepository } from './metrics.geo.repository';

export class MetricsGeoService {
  async getByCountry(filters: { client?: string; source?: string; device?: string; startDate?: string; endDate?: string }) {
    const rows = await MetricGeoRepository.getByCountry(filters);
    return rows.map(r => ({
      country: r.country,
      impressions: r._sum.impressions ?? 0,
      reach: r._sum.reach ?? 0,
      clicks: r._sum.clicks ?? 0,
      spend: r._sum.spend ?? 0,
    }));
  }

  async getByDevice(filters: { client?: string; source?: string; startDate?: string; endDate?: string }) {
    const rows = await MetricGeoRepository.getByDevice(filters);
    return rows.map(r => ({
      device: r.device_platform,
      impressions: r._sum.impressions ?? 0,
      reach: r._sum.reach ?? 0,
      clicks: r._sum.clicks ?? 0,
      spend: r._sum.spend ?? 0,
    }));
  }
}
```

### 6. Controller — nuevos endpoints

Agregar a `src/modules/metrics/metrics.controller.ts` (o crear `metrics.geo.controller.ts` separado si la clase se vuelve grande):

```typescript
public getGeo = async (req: Request, res: Response): Promise<void> => {
  const { client, source, device, start, end } = req.query;
  const result = await this.geoService.getByCountry({
    client: client as string,
    source: source as string,
    device: device as string,
    startDate: start as string,
    endDate: end as string,
  });
  res.json(result);
};

public getDevices = async (req: Request, res: Response): Promise<void> => {
  const { client, source, start, end } = req.query;
  const result = await this.geoService.getByDevice({
    client: client as string,
    source: source as string,
    startDate: start as string,
    endDate: end as string,
  });
  res.json(result);
};
```

### 7. Router — registrar rutas

En el archivo de rutas de metrics (buscar el router que registra `/metrics/*`), agregar:

```
GET /metrics/geo     → MetricsController.getGeo
GET /metrics/devices → MetricsController.getDevices
```

### 8. Integración ETL en meta.service.ts

En el método principal de sync (probablemente `syncBrandData` o equivalente), después de hacer el sync de ads normal, llamar a `fetchAdInsightsGeo` y guardar con `MetricGeoRepository.upsertMany`.

El `client` para los registros de MetricGeo debe ser el `page_name` de la MetaAccount, igual que en las métricas normales.

## Contratos de respuesta

**GET /metrics/geo**
```json
[
  { "country": "MX", "impressions": 120000, "reach": 95000, "clicks": 3400, "spend": 1250.50 },
  { "country": "US", "impressions": 80000, "reach": 60000, "clicks": 2100, "spend": 980.00 }
]
```

**GET /metrics/devices**
```json
[
  { "device": "mobile", "impressions": 180000, "reach": 140000, "clicks": 5000, "spend": 2100.00 },
  { "device": "desktop", "impressions": 40000, "reach": 30000, "clicks": 800, "spend": 380.00 }
]
```

## Importante

- No modificar la tabla `Metric` existente ni su ETL actual.
- Los campos `country` e `impressions` etc. son los del response de Meta nivel `account` con breakdown country+device_platform.
- El campo `source` en `MetricGeo` debe ser `'meta'` o `'tiktok'` (no el publisher_platform).
- Usar retry 3× igual que el cliente Axios existente.
- Agregar logs Winston con nivel debug para cada batch de geo upserts.
