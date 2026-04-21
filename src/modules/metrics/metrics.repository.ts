import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class MetricsRepository {
  // src/modules/metrics/metrics.repository.ts

  static async getMetrics(filters: {
    client?: string;
    source?: string;
    platform?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { client, source, platform, startDate, endDate } = filters;

    const where: any = {};

    if (client) where.client = client;
    if (source && source !== 'all') where.source = source;
    if (platform && platform !== 'all') where.platform = platform;
    where.type = 'ad'; // ← SIEMPRE filtrar solo ads, no posts

    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }

    return await prisma.metric.findMany({
      where,
      orderBy: { date: 'desc' },
    });
  }

  static async getSummary(filters: {
    client?: string;
    source?: string;
    platform?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { client, source, platform, startDate, endDate } = filters;

    const where: any = {};

    if (client) where.client = client;
    if (source && source !== 'all') where.source = source;
    if (platform && platform !== 'all') where.platform = platform;
    where.type = 'ad';

    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }

    const aggregations = await prisma.metric.aggregate({
      where,
      _sum: {
        impressions: true,
        reach: true,
        clicks: true,
        spend: true,
        conversions: true,
      },
    });

    const totals = aggregations._sum;
    const spend = totals.spend ?? 0;
    const clicks = totals.clicks ?? 0;
    const impressions = totals.impressions ?? 0;
    const conversions = totals.conversions ?? 0;

    return {
      impressions,
      reach: totals.reach ?? 0,
      clicks,
      spend,
      conversions,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      cpc: clicks > 0 ? spend / clicks : 0,
      cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
      cost_per_result: conversions > 0 ? spend / conversions : 0,
    };
  }

  static async getOrganicMetrics(filters: {
    client?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      const { client, source, startDate, endDate } = filters;

      return await (prisma as any).organicMetric.findMany({
        where: {
          client: client,
          source: source,
          date: {
            gte: startDate,
            lte: endDate,
          },
        },
        orderBy: {
          date: 'asc',
        },
      });
    } catch (error: any) {
      logger.error(`Error fetching organic metrics: ${error.message}`);
      throw error;
    }
  }

  static async getPosts(filters: {
    client?: string;
    source?: string;
    type?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      const { client, source, type, status, startDate, endDate } = filters;

      const where: any = { client };

      if (source && source !== 'all') where.source = source;
      if (type && type !== 'all') where.type = type;
      if (status && status !== 'all') where.status = status;

      if (startDate || endDate) {
        where.published_at = {};
        if (startDate) where.published_at.gte = new Date(startDate);
        if (endDate) where.published_at.lte = new Date(endDate);
      }

      logger.debug('Fetching posts with filters:', where);

      return await (prisma as any).post.findMany({
        where,
        orderBy: {
          published_at: 'desc',
        },
      });
    } catch (error: any) {
      logger.error(`Error fetching posts from database: ${error.message}`);
      throw error;
    }
  }

  static async getClients() {
    try {
      const metricsClients = await prisma.metric.findMany({
        select: { client: true },
        distinct: ['client'],
      });
      const postsClients = await (prisma as any).post.findMany({
        select: { client: true },
        distinct: ['client'],
      });

      const allClients = new Set([
        ...metricsClients.map((c: any) => c.client),
        ...postsClients.map((c: any) => c.client)
      ]);

      return Array.from(allClients).filter(Boolean).sort();
    } catch (error: any) {
      logger.error(`Error fetching clients: ${error.message}`);
      throw error;
    }
  }
}
