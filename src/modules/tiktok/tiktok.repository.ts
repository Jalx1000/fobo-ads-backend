import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class TiktokRepository {
  static async saveMetrics(metrics: any[]) { // Using any[] to bypass initial linter issues
    try {
      logger.info(`Saving ${metrics.length} TikTok metrics to the database...`);
      
      const operations = metrics.map((metric) =>
        prisma.metric.upsert({
          where: {
            metric_unique_constraint: {
              source: metric.source,
              platform: metric.platform ?? 'all',
              client: (metric as any).client,
              date: metric.date,
              campaign: metric.campaign,
              adset: metric.adset ?? '',
              ad: metric.ad ?? '',
              ad_id: metric.ad_id ?? '',
            },
          } as any,
          update: {
            impressions: metric.impressions,
            reach: metric.reach,
            clicks: metric.clicks,
            ctr: metric.ctr,
            spend: metric.spend,
            conversions: metric.conversions,
            cost_per_result: metric.cost_per_result,
          },
          create: {
            ...metric,
            client: (metric as any).client
          },
        })
      );

      const results = await prisma.$transaction(operations);
      logger.info(`Successfully saved ${results.length} TikTok metrics.`);
      return results;
    } catch (error: any) {
      logger.error(`Error saving TikTok metrics to the database: ${error.message}`);
      throw error;
    }
  }
}
