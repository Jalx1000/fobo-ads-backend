import { MetricGeoRepository } from './metrics.geo.repository';
import { logger } from '../../core/utils/logger';

export class MetricsGeoService {
  async getByCountry(filters: {
    client?: string;
    source?: string;
    device?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      const rows = await MetricGeoRepository.getByCountry(filters);
      return rows.map((r) => ({
        country: r.country,
        impressions: r._sum.impressions ?? 0,
        reach: r._sum.reach ?? 0,
        clicks: r._sum.clicks ?? 0,
        spend: r._sum.spend ?? 0,
      }));
    } catch (error: any) {
      logger.error(`MetricsGeoService.getByCountry: ${error.message}`);
      throw error;
    }
  }

  async getByDevice(filters: {
    client?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      const rows = await MetricGeoRepository.getByDevice(filters);
      return rows.map((r) => ({
        device: r.device_platform,
        impressions: r._sum.impressions ?? 0,
        reach: r._sum.reach ?? 0,
        clicks: r._sum.clicks ?? 0,
        spend: r._sum.spend ?? 0,
      }));
    } catch (error: any) {
      logger.error(`MetricsGeoService.getByDevice: ${error.message}`);
      throw error;
    }
  }
}
