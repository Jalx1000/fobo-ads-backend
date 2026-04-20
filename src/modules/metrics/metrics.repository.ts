import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class MetricsRepository {
  static async getMetrics(filters: {
    client?: string;
    source?: string;
    platform?: string; // Nuevo filtro
    startDate?: string;
    endDate?: string;
  }) {
    try {
      const { client, source, platform, startDate, endDate } = filters;
      
      return await prisma.metric.findMany({
        where: {
          client: client,
          source: source,
          platform: platform, // Aplicar filtro de plataforma
          date: {
            gte: startDate,
            lte: endDate,
          },
        } as any,
        orderBy: {
          date: 'desc',
        },
      });
    } catch (error) {
      logger.error('Error fetching metrics from database', error);
      throw error;
    }
  }

  static async getSummary(filters: {
    client?: string;
    source?: string;
    platform?: string; // Nuevo filtro
    startDate?: string;
    endDate?: string;
  }) {
    try {
      const { client, source, platform, startDate, endDate } = filters;

      const aggregations = await prisma.metric.aggregate({
        where: {
          client: client,
          source: source,
          platform: platform, // Aplicar filtro de plataforma
          date: {
            gte: startDate,
            lte: endDate,
          },
        } as any,
        _sum: {
          impressions: true,
          reach: true,
          clicks: true,
          spend: true,
          conversions: true,
        },
      });

      const totals = aggregations._sum || {
        impressions: 0,
        reach: 0,
        clicks: 0,
        spend: 0,
        conversions: 0,
      };
      
      const spend = totals.spend || 0;
      const clicks = totals.clicks || 0;
      const impressions = totals.impressions || 0;
      const conversions = totals.conversions || 0;

      return {
        impressions,
        reach: totals.reach || 0,
        clicks,
        spend,
        conversions,
        ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
        cpc: clicks > 0 ? spend / clicks : 0,
        cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
        cost_per_result: conversions > 0 ? spend / conversions : 0,
      };
    } catch (error) {
      logger.error('Error fetching metrics summary', error);
      throw error;
    }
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
    } catch (error) {
      logger.error('Error fetching organic metrics', error);
      throw error;
    }
  }
}
