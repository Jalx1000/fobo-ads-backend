import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class PostsRepository {
  static async saveMetricsBulk(metrics: any[]) {
    try {
      logger.info(`Saving ${metrics.length} posts metrics to the database...`);
      
      const results = [];
      // Guardar uno por uno para evitar errores masivos y manejar payloads grandes
      for (const metric of metrics) {
        try {
          const res = await (prisma as any).metric.upsert({
            where: {
              metric_unique_constraint: {
                source: metric.source,
                platform: metric.platform,
                client: metric.client,
                date: metric.date,
                campaign: metric.campaign ?? '',
                adset: metric.adset ?? '',
                ad: metric.ad ?? '',
                ad_id: metric.ad_id ?? '',
              },
            },
            update: {
              content: metric.content,
              image_url: metric.image_url,
              permalink: metric.permalink,
              impressions: metric.impressions,
              reach: metric.reach,
              clicks: metric.clicks,
              ctr: metric.ctr,
              conversions: metric.conversions,
              type: metric.type,
            },
            create: metric,
          });
          results.push(res);
        } catch (e: any) {
          logger.error(`Error saving individual post metric ${metric.ad_id}: ${e.message}`);
        }
      }

      logger.info(`Successfully saved ${results.length} posts metrics.`);
      return results;
    } catch (error: any) {
      logger.error(`Error saving posts metrics to DB: ${error.message}`);
      throw error;
    }
  }
}
