import { prisma } from '../../core/database/prisma.service';
import { Prisma, GoogleAnalyticsMetric } from '@prisma/client';
import { logger } from '../../core/utils/logger';

const BATCH_SIZE = 50;

export interface GoogleMetricsFilters {
  property_id?: string;
  client?: string;
  startDate?: string;
  endDate?: string;
}

export class GoogleMetricsRepository {
  static async upsertMetrics(
    metrics: Prisma.GoogleAnalyticsMetricCreateInput[],
  ): Promise<number> {
    let upserted = 0;

    for (let i = 0; i < metrics.length; i += BATCH_SIZE) {
      const batch = metrics.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map((m) =>
          prisma.googleAnalyticsMetric.upsert({
            where: {
              ga_metric_unique: {
                property_id:    m.property_id,
                date:           m.date,
                session_source: m.session_source ?? '',
                session_medium: m.session_medium ?? '',
              },
            },
            create: m,
            update: {
              sessions:             m.sessions,
              active_users:         m.active_users,
              new_users:            m.new_users,
              screen_page_views:    m.screen_page_views,
              bounce_rate:          m.bounce_rate,
              avg_session_duration: m.avg_session_duration,
              key_events:           m.key_events,
              event_count:          m.event_count,
              total_revenue:        m.total_revenue,
            },
          }),
        ),
      );

      upserted += batch.length;
      logger.debug(
        `[google-metrics] upserted batch ${Math.ceil((i + 1) / BATCH_SIZE)} (${upserted}/${metrics.length})`,
      );
    }

    return upserted;
  }

  static buildWhere(filters: GoogleMetricsFilters): any {
    const where: any = {};
    if (filters.property_id) where.property_id = filters.property_id;
    if (filters.client !== undefined) where.client = filters.client;
    if (filters.startDate || filters.endDate) {
      where.date = {};
      if (filters.startDate) where.date.gte = filters.startDate;
      if (filters.endDate)   where.date.lte = filters.endDate;
    }
    return where;
  }

  static async getMetrics(filters: GoogleMetricsFilters): Promise<GoogleAnalyticsMetric[]> {
    return prisma.googleAnalyticsMetric.findMany({
      where: this.buildWhere(filters),
      orderBy: { date: 'desc' },
    });
  }

  static async getSummary(filters: GoogleMetricsFilters) {
    const where = this.buildWhere(filters);
    const rows = await prisma.googleAnalyticsMetric.findMany({ where });

    let sessions = 0, active_users = 0, new_users = 0, screen_page_views = 0;
    let key_events = 0, event_count = 0, total_revenue = 0;
    let bounceWeighted = 0, durWeighted = 0;
    let viewsWeight = 0, sessWeight = 0;

    for (const r of rows) {
      sessions          += r.sessions;
      active_users      += r.active_users;
      new_users         += r.new_users;
      screen_page_views += r.screen_page_views;
      key_events        += r.key_events;
      event_count       += r.event_count;
      total_revenue     += r.total_revenue;
      bounceWeighted    += r.bounce_rate * (r.screen_page_views || 1);
      durWeighted       += r.avg_session_duration * (r.sessions || 1);
      viewsWeight       += (r.screen_page_views || 1);
      sessWeight        += (r.sessions || 1);
    }

    return {
      sessions,
      active_users,
      new_users,
      screen_page_views,
      key_events,
      event_count,
      total_revenue,
      bounce_rate:          viewsWeight > 0 ? bounceWeighted / viewsWeight : 0,
      avg_session_duration: sessWeight  > 0 ? durWeighted    / sessWeight  : 0,
    };
  }

  static async getSources(filters: GoogleMetricsFilters) {
    const where = this.buildWhere(filters);
    const rows = await prisma.googleAnalyticsMetric.groupBy({
      by: ['session_source', 'session_medium'],
      where,
      _sum: {
        sessions:          true,
        active_users:      true,
        screen_page_views: true,
        key_events:        true,
        event_count:       true,
      },
    });

    return rows
      .map((r) => ({
        session_source:    r.session_source,
        session_medium:    r.session_medium,
        sessions:          r._sum.sessions          ?? 0,
        active_users:      r._sum.active_users      ?? 0,
        screen_page_views: r._sum.screen_page_views ?? 0,
        key_events:        r._sum.key_events        ?? 0,
        event_count:       r._sum.event_count       ?? 0,
      }))
      .sort((a, b) => b.sessions - a.sessions);
  }
}
