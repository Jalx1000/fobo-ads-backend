import { Prisma } from '@prisma/client';

// GA4 Data API v1 response shape
interface GA4Row {
  dimensionValues: { value: string }[];
  metricValues: { value: string }[];
}

interface GA4Response {
  dimensionHeaders: { name: string }[];
  metricHeaders: { name: string; type: string }[];
  rows?: GA4Row[];
}

// Order of dimensions in the request (must match google-metrics.service.ts):
//   [0] date, [1] sessionSource, [2] sessionMedium
// Order of metrics in the request:
//   [0] sessions, [1] activeUsers, [2] newUsers, [3] screenPageViews,
//   [4] bounceRate, [5] averageSessionDuration,
//   [6] keyEvents, [7] eventCount, [8] totalRevenue
export class GoogleMetricsTransformer {
  static transform(
    response: GA4Response,
    propertyId: string,
    client: string,
  ): Prisma.GoogleAnalyticsMetricCreateInput[] {
    const rows = response.rows ?? [];

    return rows.map((row) => {
      const dimVals = row.dimensionValues.map((d) => d.value);
      const metVals = row.metricValues.map((m) => m.value);

      const rawDate       = dimVals[0] ?? '';
      const sessionSource = dimVals[1] ?? '';
      const sessionMedium = dimVals[2] ?? '';

      const date = rawDate.length === 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : rawDate;

      return {
        property_id:          propertyId,
        client,
        date,
        session_source:       sessionSource,
        session_medium:       sessionMedium,
        sessions:             parseInt(metVals[0] ?? '0', 10),
        active_users:         parseInt(metVals[1] ?? '0', 10),
        new_users:            parseInt(metVals[2] ?? '0', 10),
        screen_page_views:    parseInt(metVals[3] ?? '0', 10),
        bounce_rate:          parseFloat(metVals[4] ?? '0'),  // GA4 returns 0-1 decimal
        avg_session_duration: parseFloat(metVals[5] ?? '0'),  // seconds
        key_events:           parseInt(metVals[6] ?? '0', 10),
        event_count:          parseInt(metVals[7] ?? '0', 10),
        total_revenue:        parseFloat(metVals[8] ?? '0'),
      };
    });
  }
}
