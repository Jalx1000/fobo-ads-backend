import { MetricsRepository } from './metrics.repository';
import { logger } from '../../core/utils/logger';
import { prisma } from '../../core/database/prisma.service';
import { MetaService } from '../meta/meta.service';

export class MetricsService {
  async getMetrics(filters: {
    client?: string;
    source?: string;
    platform?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getMetrics(filters);
    } catch (error) {
      logger.error('Error in MetricsService.getMetrics', error);
      throw error;
    }
  }

  async getSummary(filters: {
    client?: string;
    source?: string;
    platform?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getSummary(filters);
    } catch (error) {
      logger.error('Error in MetricsService.getSummary', error);
      throw error;
    }
  }

  async getOrganicMetrics(filters: {
    client?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getOrganicMetrics(filters);
    } catch (error) {
      logger.error('Error in MetricsService.getOrganicMetrics', error);
      throw error;
    }
  }

  async getPosts(filters: {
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
      return await MetricsRepository.getPosts(filters);
    } catch (error: any) {
      logger.error('Error in MetricsService.getPosts', error);
      throw error;
    }
  }

  async getSmartReport(params: {
    brandId: string;
    start: string;
    end: string;
    platform?: string;
  }) {
    const { brandId, start, end, platform } = params;

    const brand = await prisma.brand.findFirst({
      where: { OR: [{ id: brandId }, { slug: brandId }] },
      include: { metaAccounts: true },
    });

    if (!brand) throw new Error(`Marca "${brandId}" no encontrada`);

    const pageNames = (brand as any).metaAccounts
      .map((a: any) => a.page_name)
      .filter(Boolean) as string[];

    const hasAccounts = (brand as any).metaAccounts.length > 0;
    let synced = false;

    if (hasAccounts && pageNames.length > 0) {
      const existing = await prisma.metric.count({
        where: { client: { in: pageNames }, type: 'ad', date: { gte: start, lte: end } },
      });

      if (existing === 0) {
        const metaService = new MetaService();
        await metaService.syncBrandData(brand.id, start, end);
        synced = true;
      }
    }

    const report = await MetricsRepository.getReport({ pageNames, start, end, platform });

    return {
      brand:       { id: brand.id, name: brand.name, slug: brand.slug, agency: brand.agency },
      period:      { start, end },
      synced,
      hasAccounts,
      ...(report ?? {
        hasData:    false,
        summary:    { spend:0,reach:0,impressions:0,clicks:0,conversions:0,engagements:0,posts:0,cpm:0,ctr:0,cost_per_result:0,engagement_rate:0 },
        byPlatform: [],
        organic:    { facebook:{followers:0,new_followers:0}, instagram:{followers:0,new_followers:0} },
        topPosts:   { byReach:[], byEngagement:[] },
      }),
    };
  }

  async getClients() {
    try {
      return await MetricsRepository.getClients();
    } catch (error: any) {
      logger.error('Error in MetricsService.getClients', error);
      throw error;
    }
  }
}
