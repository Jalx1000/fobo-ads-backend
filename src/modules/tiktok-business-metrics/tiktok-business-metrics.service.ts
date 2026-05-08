import { TiktokBusinessMetricFilters, TiktokBusinessMetricsRepository } from './tiktok-business.repository';
import { TiktokBusinessMetricsReportingService } from './tiktok-business.reporting.service';

export class TiktokBusinessMetricsService {
  private reporting = new TiktokBusinessMetricsReportingService();

  getMetrics(filters: TiktokBusinessMetricFilters) {
    return TiktokBusinessMetricsRepository.getMetrics(filters);
  }

  getSummary(filters: TiktokBusinessMetricFilters) {
    return TiktokBusinessMetricsRepository.getSummary(filters);
  }

  getDaily(filters: TiktokBusinessMetricFilters) {
    return TiktokBusinessMetricsRepository.getDaily(filters);
  }

  getCampaigns(filters: TiktokBusinessMetricFilters, limit?: number) {
    return TiktokBusinessMetricsRepository.getCampaigns(filters, limit);
  }

  sync(params: { accountId?: string; brandId?: string; start?: string; end?: string }) {
    return this.reporting.sync(params);
  }

  cronDaily() {
    return this.reporting.cronDaily();
  }
}
