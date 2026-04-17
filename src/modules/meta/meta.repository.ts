import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class MetaRepository {
  static async saveMetrics(metrics: Prisma.MetricCreateManyInput[]) {
    try {
      logger.info(`Saving ${metrics.length} metrics to the database...`);
      
      const operations = metrics.map((metric) =>
        prisma.metric.upsert({
          where: {
            metric_unique_constraint: {
              source: metric.source,
              date: metric.date,
              campaign: metric.campaign,
              adset: metric.adset ?? '',
              ad: metric.ad ?? '',
            },
          },
          update: {
            impressions: metric.impressions,
            reach: metric.reach,
            clicks: metric.clicks,
            ctr: metric.ctr,
            spend: metric.spend,
            conversions: metric.conversions,
            cost_per_result: metric.cost_per_result,
          },
          create: metric,
        })
      );

      const results = await prisma.$transaction(operations);
      logger.info(`Successfully saved ${results.length} metrics.`);
      return results;
    } catch (error) {
      logger.error('Error saving metrics to the database', error);
      throw error;
    }
  }
}
