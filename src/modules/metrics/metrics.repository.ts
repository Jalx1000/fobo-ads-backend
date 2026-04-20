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
    } catch (error: any) {
      logger.error(`Error fetching metrics from database: ${error.message}`);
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
    } catch (error: any) {
      logger.error(`Error fetching metrics summary: ${error.message}`);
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
      
      const where: any = { 
        client,
        type: 'post' // Forzar a buscar solo registros de tipo 'post' en la tabla unificada
      };

      if (source && source !== 'all') where.source = source;
      // if (type && type !== 'all') where.type = type; // Comentado por ahora ya que type es fijo
      // if (status && status !== 'all') where.status = status;
      
      if (startDate || endDate) {
        where.date = {};
        if (startDate) where.date.gte = startDate;
        if (endDate) where.date.lte = endDate;
      }

      logger.debug('Fetching posts with filters:', where);

      return await prisma.metric.findMany({
        where: where as any,
        orderBy: {
          date: 'desc',
        },
      });
    } catch (error: any) {
      logger.error(`Error fetching posts from database: ${error.message}`);
      throw error;
    }
  }
}
