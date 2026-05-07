import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class MetricGeoRepository {
  static async upsertMany(items: Array<{
    source: string;
    client: string;
    date: string;
    country: string;
    device_platform: string;
    impressions: number;
    reach: number;
    clicks: number;
    spend: number;
  }>) {
    const BATCH_SIZE = 50;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map((item) =>
          prisma.metricGeo.upsert({
            where: {
              metric_geo_unique: {
                source: item.source,
                client: item.client,
                date: item.date,
                country: item.country,
                device_platform: item.device_platform,
              },
            },
            update: {
              impressions: item.impressions,
              reach: item.reach,
              clicks: item.clicks,
              spend: item.spend,
            },
            create: item,
          })
        )
      );
      logger.debug(`MetricGeoRepository: upserted batch ${i / BATCH_SIZE + 1} (${batch.length} rows)`);
    }
  }

  static async getByCountry(filters: {
    client?: string;
    source?: string;
    device?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { client, source, device, startDate, endDate } = filters;

    const where: any = { NOT: { country: '' } };
    if (client) where.client = client;
    if (source && source !== 'all') where.source = source;
    if (device && device !== 'all') where.device_platform = device;

    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }

    return prisma.metricGeo.groupBy({
      by: ['country'],
      where,
      _sum: { impressions: true, reach: true, clicks: true, spend: true },
      orderBy: { _sum: { impressions: 'desc' } },
    });
  }

  static async getByDevice(filters: {
    client?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { client, source, startDate, endDate } = filters;

    const where: any = { NOT: { device_platform: 'all' } };
    if (client) where.client = client;
    if (source && source !== 'all') where.source = source;

    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }

    return prisma.metricGeo.groupBy({
      by: ['device_platform'],
      where,
      _sum: { impressions: true, reach: true, clicks: true, spend: true },
      orderBy: { _sum: { impressions: 'desc' } },
    });
  }
}
