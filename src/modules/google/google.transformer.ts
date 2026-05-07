import { Prisma } from '@prisma/client';

// Formato de respuesta GA4 Data API v1
interface GA4Row {
  dimensionValues: { value: string }[];
  metricValues: { value: string }[];
}

interface GA4Response {
  dimensionHeaders: { name: string }[];
  metricHeaders: { name: string; type: string }[];
  rows?: GA4Row[];
}

// Orden de dimensiones en la request (debe coincidir con google.service.ts)
// [0] date, [1] sessionSource, [2] sessionMedium
// Orden de métricas en la request:
// [0] sessions, [1] activeUsers, [2] newUsers, [3] screenPageViews,
// [4] bounceRate, [5] averageSessionDuration,
// [6] keyEvents (antes: conversions), [7] eventCount, [8] totalRevenue
//
// Mapeo a la tabla Metric (sin migración de schema):
//   clicks          ← sessions
//   reach           ← activeUsers
//   impressions     ← screenPageViews
//   engagements     ← newUsers
//   ctr             ← bounceRate
//   cost_per_result ← averageSessionDuration
//   conversions     ← keyEvents      (renombrar en UI a "Eventos clave")
//   cpm             ← eventCount     (campo libre, renombrar en UI a "Eventos")
//   spend           ← totalRevenue

export class GoogleTransformer {
  static transform(
    response: GA4Response,
    propertyId: string,
    client: string,
  ): Prisma.MetricCreateInput[] {
    const rows = response.rows ?? [];

    return rows.map((row) => {
      const dimVals = row.dimensionValues.map((d) => d.value);
      const metVals = row.metricValues.map((m) => m.value);

      // Dimensiones
      const rawDate       = dimVals[0] ?? '';  // YYYYMMDD
      const sessionSource = dimVals[1] ?? '';
      const sessionMedium = dimVals[2] ?? '';

      // Convertir fecha YYYYMMDD → YYYY-MM-DD
      const date = rawDate.length === 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : rawDate;

      // Métricas
      const sessions               = parseInt(metVals[0] ?? '0', 10);
      const activeUsers            = parseInt(metVals[1] ?? '0', 10);
      const newUsers               = parseInt(metVals[2] ?? '0', 10);
      const screenPageViews        = parseInt(metVals[3] ?? '0', 10);
      const bounceRate             = parseFloat(metVals[4] ?? '0');
      const averageSessionDuration = parseFloat(metVals[5] ?? '0');
      const keyEvents              = parseInt(metVals[6] ?? '0', 10);
      const eventCount             = parseInt(metVals[7] ?? '0', 10);
      const totalRevenue           = parseFloat(metVals[8] ?? '0');

      return {
        source:          propertyId,
        platform:        'google_analytics',
        client,
        type:            'web',
        date,
        campaign:        sessionSource,   // sessionSource → campaign
        adset:           sessionMedium,   // sessionMedium → adset
        ad:              '',              // GA4 no tiene nivel de anuncio
        ad_id:           '',
        impressions:     screenPageViews,
        clicks:          sessions,
        reach:           activeUsers,
        conversions:     keyEvents,
        spend:           totalRevenue,
        engagements:     newUsers,
        ctr:             bounceRate,
        cost_per_result: averageSessionDuration,
        cpm:             eventCount,      // GA4: número de eventos
      };
    });
  }
}
