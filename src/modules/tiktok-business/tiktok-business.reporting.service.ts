import { logger } from '../../core/utils/logger';
import { tiktokBusinessSdk } from './tiktok-business.sdk';
import { TiktokBusinessRepository } from './tiktok-business.repository';
import { TiktokBusinessTransformer } from './tiktok-business.transformer';

const REPORT_METRICS = [
  'spend',
  'impressions',
  'reach',
  'clicks',
  'ctr',
  'cpm',
  'conversion',
  'cost_per_conversion',
  'campaign_name',
  'adgroup_name',
  'ad_name',
  'objective_type',
];

const REPORT_DIMENSIONS = ['stat_time_day', 'campaign_id', 'adgroup_id', 'ad_id'];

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

export class TiktokBusinessReportingService {
  async listAccounts() {
    const accounts = (await TiktokBusinessRepository.getAccounts()).filter(Boolean);
    return accounts.map((acc) => ({
      id: acc.id,
      advertiser_id: acc.advertiser_id,
      advertiser_name: acc.advertiser_name,
      brandId: acc.brandId,
      brand: acc.brand,
      last_synced_at: acc.last_synced_at,
      token_status: acc.needs_reconnect ? 'expired' : this.tokenStatus(acc.expires_at),
    }));
  }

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
      throw new Error('No se encontro una cuenta TikTok Ads asignada para sincronizar');
    }
    if (!account.brand) {
      throw new Error('La cuenta TikTok Ads debe estar asignada a una marca antes de sincronizar');
    }
    if (account.needs_reconnect || (account.expires_at && account.expires_at.getTime() <= Date.now())) {
      throw new Error('El token de TikTok Ads expiro. Reconecta la cuenta desde Cuentas.');
    }

    const rawRows = await this.fetchAllPages({
      advertiserId: account.advertiser_id,
      accessToken: account.access_token,
      start,
      end,
    });
    const metrics = TiktokBusinessTransformer.transform(rawRows, account.brand.name);
    if (metrics.length > 0) {
      await TiktokBusinessRepository.saveMetrics(metrics);
    }
    await TiktokBusinessRepository.updateLastSynced(account.id);

    return {
      success: true,
      accountId: account.id,
      advertiserId: account.advertiser_id,
      client: account.brand.name,
      start,
      end,
      count: metrics.length,
    };
  }

  async cronDaily() {
    const range = defaultRange();
    const accounts = (await TiktokBusinessRepository.getAccounts({ assignedOnly: true })).filter(Boolean);
    const results = [];

    for (const account of accounts) {
      try {
        const result = await this.sync({ accountId: account.id, start: range.start, end: range.end });
        results.push({ accountId: account.id, status: 'ok', count: result.count });
      } catch (e: any) {
        logger.warn(`TikTok Business cron fallo para ${account.advertiser_name}: ${e.message}`);
        results.push({ accountId: account.id, status: 'failed', error: e.message });
      }
    }

    return { start: range.start, end: range.end, results };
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

  private tokenStatus(expiresAt: Date | null) {
    if (!expiresAt) return 'no_expiry';
    const remaining = expiresAt.getTime() - Date.now();
    if (remaining <= 0) return 'expired';
    if (remaining < 7 * 24 * 60 * 60 * 1000) return 'expiring_soon';
    return 'valid';
  }
}
