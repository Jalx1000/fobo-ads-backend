import { prisma } from '../../core/database/prisma.service';
import { Prisma } from '@prisma/client';
import { logger } from '../../core/utils/logger';

const BATCH_SIZE = 50;

export class GoogleRepository {
  static async upsertMetrics(metrics: Prisma.MetricCreateInput[]): Promise<number> {
    let upserted = 0;

    for (let i = 0; i < metrics.length; i += BATCH_SIZE) {
      const batch = metrics.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map((metric) =>
          prisma.metric.upsert({
            where: {
              metric_unique_constraint: {
                source:   metric.source as string,
                platform: metric.platform as string,
                client:   metric.client as string,
                date:     metric.date as string,
                campaign: (metric.campaign as string) ?? '',
                adset:    (metric.adset as string) ?? '',
                ad:       (metric.ad as string) ?? '',
                ad_id:    (metric.ad_id as string) ?? '',
              },
            },
            create: metric,
            update: {
              impressions:     metric.impressions,
              clicks:          metric.clicks,
              reach:           metric.reach,
              conversions:     metric.conversions,
              spend:           metric.spend,
              engagements:     metric.engagements,
              ctr:             metric.ctr,
              cost_per_result: metric.cost_per_result,
              cpm:             metric.cpm,
            },
          }),
        ),
      );

      upserted += batch.length;
      logger.debug(
        `Google Analytics: upserted batch ${Math.ceil((i + 1) / BATCH_SIZE)} (${upserted}/${metrics.length})`,
      );
    }

    return upserted;
  }
}
