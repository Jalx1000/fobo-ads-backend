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

    if (client !== undefined) where.client = client;
    if (source && source !== 'all') where.source = source;
    if (platform && platform !== 'all') where.platform = platform;
    where.type = 'ad';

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

    if (client !== undefined) where.client = client;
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

      return await prisma.organicMetric.findMany({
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
    page?: number;
    limit?: number;
  }) {
    try {
      const { client, source, type, status, startDate, endDate } = filters;
      const page = Math.max(1, filters.page ?? 1);
      const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
      const skip = (page - 1) * limit;

      const where: any = {};
      if (client && client !== 'all') where.client = client;

      if (source && source !== 'all') where.source = source;
      if (type && type !== 'all') where.type = type;
      if (status && status !== 'all') where.status = status;

      if (startDate || endDate) {
        where.published_at = {};
        if (startDate) where.published_at.gte = new Date(startDate);
        if (endDate) where.published_at.lte = new Date(`${endDate}T23:59:59.999Z`);
      }

      logger.debug('Fetching posts with filters:', where);

      const [data, total] = await Promise.all([
        prisma.post.findMany({
          where,
          orderBy: { published_at: 'desc' },
          skip,
          take: limit,
        }),
        prisma.post.count({ where }),
      ]);

      return {
        data,
        total,
        page,
        limit,
        hasMore: skip + data.length < total,
      };
    } catch (error: any) {
      logger.error(`Error fetching posts from database: ${error.message}`);
      throw error;
    }
  }

  static async getReport(params: {
    pageNames: string[];
    start: string;
    end: string;
    platform?: string;
  }) {
    const { pageNames, start, end, platform } = params;
    if (!pageNames.length) return null;

    const metricWhere: any = {
      client: { in: pageNames },
      type: 'ad',
      date: { gte: start, lte: end },
    };
    if (platform && platform !== 'all') metricWhere.platform = platform;

    const postWhere: any = {
      client: { in: pageNames },
      published_at: { gte: new Date(start + 'T00:00:00Z'), lte: new Date(end + 'T23:59:59Z') },
    };
    if (platform && platform !== 'all') postWhere.source = platform;

    const organicWhere: any = {
      client: { in: pageNames },
      date: { gte: start, lte: end },
    };
    if (platform && platform !== 'all') organicWhere.source = platform;

    const [agg, byPlatformRaw, organic, topByReach, topByEngagement, postCount] = await Promise.all([
      prisma.metric.aggregate({
        where: metricWhere,
        _sum: { spend: true, reach: true, impressions: true, clicks: true, conversions: true, engagements: true, cpm: true },
        _count: true,
      }),
      prisma.metric.groupBy({
        by: ['platform'],
        where: metricWhere,
        _sum: { spend: true, reach: true, impressions: true, clicks: true, conversions: true, engagements: true },
      }),
      prisma.organicMetric.findMany({ where: organicWhere, orderBy: { date: 'desc' } }),
      prisma.post.findMany({ where: postWhere, orderBy: { reach: 'desc' }, take: 3 }),
      prisma.post.findMany({ where: postWhere, orderBy: { engagements: 'desc' }, take: 3 }),
      prisma.post.count({ where: postWhere }),
    ]);

    const spend       = agg._sum.spend       ?? 0;
    const reach       = agg._sum.reach       ?? 0;
    const impressions = agg._sum.impressions  ?? 0;
    const clicks      = agg._sum.clicks       ?? 0;
    const conversions = agg._sum.conversions  ?? 0;
    const engagements = agg._sum.engagements  ?? 0;
    const recordCount = agg._count;

    const byPlatform = byPlatformRaw.map(p => {
      const pSpend = p._sum.spend       ?? 0;
      const pImpr  = p._sum.impressions ?? 0;
      const pEngag = p._sum.engagements ?? 0;
      return {
        platform:        p.platform,
        spend:           pSpend,
        reach:           p._sum.reach       ?? 0,
        impressions:     pImpr,
        clicks:          p._sum.clicks      ?? 0,
        conversions:     p._sum.conversions ?? 0,
        engagements:     pEngag,
        cpm:             pImpr > 0 ? (pSpend / pImpr) * 1000 : 0,
        engagement_rate: pImpr > 0 ? (pEngag / pImpr) * 100  : 0,
      };
    });

    const fbOrganic = organic.filter(o => o.source === 'facebook');
    const igOrganic = organic.filter(o => o.source === 'instagram');

    return {
      hasData: recordCount > 0,
      summary: {
        spend,
        reach,
        impressions,
        clicks,
        conversions,
        engagements,
        posts:           postCount,
        cpm:             impressions > 0 ? (spend / impressions) * 1000 : 0,
        ctr:             impressions > 0 ? (clicks / impressions) * 100  : 0,
        cost_per_result: conversions > 0 ? spend / conversions           : 0,
        engagement_rate: impressions > 0 ? (engagements / impressions) * 100 : 0,
      },
      byPlatform,
      organic: {
        facebook: {
          followers:     fbOrganic[0]?.followers_count ?? 0,
          new_followers: fbOrganic.reduce((s, o) => s + o.new_followers, 0),
        },
        instagram: {
          followers:     igOrganic[0]?.followers_count ?? 0,
          new_followers: igOrganic.reduce((s, o) => s + o.new_followers, 0),
        },
      },
      topPosts: {
        byReach:      topByReach,
        byEngagement: topByEngagement,
      },
    };
  }

  static async getClients() {
    try {
      const metricsClients = await prisma.metric.findMany({
        select: { client: true },
        distinct: ['client'],
      });
      const postsClients = await prisma.post.findMany({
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
