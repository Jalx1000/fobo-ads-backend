import { logger } from '../../core/utils/logger';
import { tiktokBusinessSdk } from '../tiktok-business/tiktok-business.sdk';
import { TiktokBusinessRepository } from '../tiktok-business/tiktok-business.repository';
import { TiktokBusinessMetricsTransformer } from './tiktok-business.transformer';
import { TiktokBusinessMetricsRepository } from './tiktok-business.repository';
import { TiktokDemographicInput } from './tiktok-business.transformer';

const REPORT_METRICS = [
  'spend', 'impressions', 'reach', 'clicks', 'ctr', 'cpm',
  'conversion', 'cost_per_conversion',
  'campaign_name', 'adgroup_name', 'ad_name', 'objective_type',
  // video engagement
  'video_play_actions', 'video_watched_2s', 'video_watched_6s',
  'video_views_p25', 'video_views_p50', 'video_views_p75', 'video_views_p100',
  'average_video_play',
  // audience & interactions
  'frequency', 'profile_visits', 'followers', 'likes', 'comments', 'shares',
];

const AUDIENCE_METRICS = [
  'spend', 'impressions', 'reach', 'clicks', 'conversion',
];

const REPORT_DIMENSIONS = ['stat_time_day', 'ad_id'];

function defaultRange() {
  const end = new Date();
  const start = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function validateDate(date: string, label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${label} debe tener formato YYYY-MM-DD`);
  }
}

function responseRows(response: any): any[] {
  const data = response?.data ?? response;
  return Array.isArray(data?.list) ? data.list : [];
}

function totalPages(response: any, currentPage: number): number {
  const data = response?.data ?? response;
  return Number(data?.page_info?.total_page) || currentPage;
}

export class TiktokBusinessMetricsReportingService {
  async sync(params: { accountId?: string; brandId?: string; start?: string; end?: string }) {
    const range = defaultRange();
    const start = params.start || range.start;
    const end = params.end || range.end;
    validateDate(start, 'start');
    validateDate(end, 'end');

    const account = params.accountId
      ? await TiktokBusinessRepository.findAccount(params.accountId)
      : params.brandId
        ? await TiktokBusinessRepository.findAccountForBrand(params.brandId)
        : null;

    if (!account) {
      throw new Error('No se encontro una cuenta TikTok Ads para sincronizar');
    }
    if (account.needs_reconnect || (account.expires_at && account.expires_at.getTime() <= Date.now())) {
      throw new Error('El token de TikTok Ads expiro. Reconecta la cuenta desde Cuentas.');
    }

    const clientName = account.brand?.name || account.advertiser_name || account.advertiser_id;
    const [rawRows, ageRows, genderRows, countryRows] = await Promise.all([
      this.fetchAllPages({ advertiserId: account.advertiser_id, accessToken: account.access_token, start, end }),
      this.fetchAudiencePages({ advertiserId: account.advertiser_id, accessToken: account.access_token, start, end, dimension: 'age' }).catch(() => []),
      this.fetchAudiencePages({ advertiserId: account.advertiser_id, accessToken: account.access_token, start, end, dimension: 'gender' }).catch(() => []),
      this.fetchAudiencePages({ advertiserId: account.advertiser_id, accessToken: account.access_token, start, end, dimension: 'country_code' }).catch(() => []),
    ]);

    const metrics = TiktokBusinessMetricsTransformer.transform(rawRows, clientName);
    const count = metrics.length > 0
      ? await TiktokBusinessMetricsRepository.upsertMetrics(metrics)
      : 0;

    // Sync demographics
    const demographics: TiktokDemographicInput[] = [
      ...TiktokBusinessMetricsTransformer.transformDemographics(ageRows, account.advertiser_id, 'age', account.brandId),
      ...TiktokBusinessMetricsTransformer.transformDemographics(genderRows, account.advertiser_id, 'gender', account.brandId),
      ...TiktokBusinessMetricsTransformer.transformDemographics(countryRows, account.advertiser_id, 'country', account.brandId),
    ];
    if (demographics.length > 0) {
      await TiktokBusinessMetricsRepository.upsertDemographics(demographics);
      logger.debug(`[tiktok-business-metrics] upserted ${demographics.length} demographic rows`);
    }

    await TiktokBusinessRepository.updateLastSynced(account.id);

    return {
      success: true,
      accountId: account.id,
      advertiserId: account.advertiser_id,
      client: clientName,
      start,
      end,
      count,
      demographics: demographics.length,
    };
  }

  async cronDaily() {
    const range = defaultRange();
    const accounts = (await TiktokBusinessRepository.getAccounts()).filter(Boolean);
    const results = [];

    for (const account of accounts) {
      try {
        const result = await this.sync({ accountId: account.id, start: range.start, end: range.end });
        results.push({ accountId: account.id, status: 'ok', count: result.count });
      } catch (e: any) {
        logger.warn(`TikTok Business metrics cron fallo para ${account.advertiser_name}: ${e.message}`);
        results.push({ accountId: account.id, status: 'failed', error: e.message });
      }
    }

    return { start: range.start, end: range.end, results };
  }

  private async fetchAudiencePages(params: {
    advertiserId: string; accessToken: string; start: string; end: string; dimension: string;
  }) {
    const allRows: any[] = [];
    const pageSize = 100;
    let page = 1;

    while (true) {
      const response = await tiktokBusinessSdk.getIntegratedReport({
        accessToken: params.accessToken,
        reportType: 'AUDIENCE',
        opts: {
          page,
          page_size: pageSize,
          advertiser_id: params.advertiserId,
          data_level: 'AUCTION_ADVERTISER',
          dimensions: ['stat_time_day', params.dimension],
          metrics: AUDIENCE_METRICS,
          start_date: params.start,
          end_date: params.end,
        },
      });

      if (typeof response?.code === 'number' && response.code !== 0) break;
      const data = response?.data ?? response;
      if (typeof data?.code === 'number' && data.code !== 0) break;

      allRows.push(...responseRows(response));
      if (page >= totalPages(response, page)) break;
      page++;
    }

    return allRows;
  }

  private async fetchAllPages(params: { advertiserId: string; accessToken: string; start: string; end: string }) {
    const allRows: any[] = [];
    const pageSize = 100;
    let page = 1;

    while (true) {
      const response = await tiktokBusinessSdk.getIntegratedReport({
        accessToken: params.accessToken,
        reportType: 'BASIC',
        opts: {
          page,
          page_size: pageSize,
          advertiser_id: params.advertiserId,
          data_level: 'AUCTION_AD',
          dimensions: REPORT_DIMENSIONS,
          metrics: REPORT_METRICS,
          start_date: params.start,
          end_date: params.end,
        },
      });

      if (typeof response?.code === 'number' && response.code !== 0) {
        throw new Error(response.message || `TikTok Business API error ${response.code}`);
      }
      const data = response?.data ?? response;
      if (typeof data?.code === 'number' && data.code !== 0) {
        throw new Error(data.message || `TikTok Business API error ${data.code}`);
      }

      allRows.push(...responseRows(response));
      if (page >= totalPages(response, page)) break;
      page++;
    }

    return allRows;
  }
}
