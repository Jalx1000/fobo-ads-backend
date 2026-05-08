import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';
import { MetricGeoRepository } from '../metrics/metrics.geo.repository';
import { MetaAccountRepository } from '../meta/meta.account.repository';
import { MetaAuthService } from '../meta/meta.auth.service';
import { SocialAccountRepository } from '../accounts/accounts.repository';
import { MetaMetricsRepository } from './meta-metrics.repository';
import { MetaMetricsTransformer } from './meta-metrics.transformer';

const adsSdk = require('facebook-nodejs-business-sdk');
const FacebookAdsApi = adsSdk.FacebookAdsApi;
const AdAccount = adsSdk.AdAccount;
const AdsInsights = adsSdk.AdsInsights;

const AD_FIELDS = [
  AdsInsights.Fields.ad_id,
  AdsInsights.Fields.ad_name,
  AdsInsights.Fields.adset_name,
  AdsInsights.Fields.campaign_name,
  AdsInsights.Fields.objective,
  AdsInsights.Fields.impressions,
  AdsInsights.Fields.reach,
  AdsInsights.Fields.clicks,
  AdsInsights.Fields.ctr,
  AdsInsights.Fields.cpm,
  AdsInsights.Fields.spend,
  AdsInsights.Fields.actions,
  AdsInsights.Fields.date_start,
  AdsInsights.Fields.date_stop,
];

const GEO_FIELDS = [
  AdsInsights.Fields.impressions,
  AdsInsights.Fields.reach,
  AdsInsights.Fields.clicks,
  AdsInsights.Fields.spend,
  AdsInsights.Fields.date_start,
  AdsInsights.Fields.date_stop,
];

interface MetaSyncAccount {
  id: string;
  brandId: string;
  page_id: string;
  page_name?: string | null;
  ad_account_id?: string | null;
  access_token?: string | null;
  source: 'meta_accounts' | 'social_accounts';
}

function normalizeAdAccountId(id: string) {
  return id.startsWith('act_') ? id : `act_${id}`;
}

function defaultRange() {
  const end = new Date();
  const start = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

function validateDate(date: string, label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${label} debe tener formato YYYY-MM-DD`);
}

export class MetaMetricsService {
  private authService = new MetaAuthService();

  async syncBrandData(brandId: string, start: string, end: string) {
    validateDate(start, 'start');
    validateDate(end, 'end');

    const accounts = await this.getBrandMetaSyncAccounts(brandId);
    if (!accounts.length) {
      throw new Error(`La marca ${brandId} no tiene cuentas Meta conectadas. Conecta una cuenta primero.`);
    }

    let adsRecords = 0;
    let geoRecords = 0;

    for (const account of accounts) {
      if (!account.ad_account_id) continue;
      const token = account.source === 'meta_accounts'
        ? await this.authService.getValidPageToken(account.page_id)
        : account.access_token;
      if (!token) continue;
      const clientName = account.page_name || brandId;

      try {
        const adsData = await this.fetchAdInsights(account.ad_account_id, token, start, end);
        const transformed = MetaMetricsTransformer.transformAds(adsData, {
          brandId: account.brandId,
          metaAccountId: account.source === 'meta_accounts' ? account.id : null,
          adAccountId: account.ad_account_id,
          clientName,
        });
        adsRecords += await MetaMetricsRepository.upsertMetrics(transformed);
      } catch (error: any) {
        logger.error(`[meta-metrics] Ads sync fallo para ${clientName} (${account.ad_account_id}): ${error.message}`);
      }

      try {
        const geoData = await this.fetchAdInsightsGeo(account.ad_account_id, token, start, end);
        const geoItems = MetaMetricsTransformer.transformGeoInsights(geoData, clientName);
        await MetricGeoRepository.upsertMany(geoItems);
        geoRecords += geoItems.length;
      } catch (error: any) {
        logger.error(`[meta-metrics] Geo sync fallo para ${clientName} (${account.ad_account_id}): ${error.message}`);
      }

      if (account.source === 'meta_accounts') {
        await MetaAccountRepository.updateLastSynced(account.id);
      } else {
        await SocialAccountRepository.updateLastSynced(account.id);
      }
      await new Promise(resolve => setTimeout(resolve, 150));
    }

    return { success: true, brandId, ads_records: adsRecords, geo_records: geoRecords };
  }

  async syncScope(params: { brandId?: string; agency?: string; start?: string; end?: string }) {
    const range = defaultRange();
    const start = params.start || range.start;
    const end = params.end || range.end;
    const scope = await this.resolveScope({ brandId: params.brandId, agency: params.agency });
    const results = [];

    for (const brand of scope.brands) {
      try {
        const result = await this.syncBrandData(brand.id, start, end);
        results.push({ status: 'ok', ...result });
      } catch (error: any) {
        results.push({ brandId: brand.id, status: 'failed', error: error.message });
      }
    }

    return { success: true, start, end, results };
  }

  async getReport(params: { brandId?: string; agency?: string; start: string; end: string; platform?: string }) {
    const scope = await this.resolveScope({ brandId: params.brandId, agency: params.agency });
    if (scope.brands.length === 0) {
      return this.emptyReport(params, scope);
    }
    const filters = {
      brandIds: scope.brandIds,
      clients: scope.clients,
      platform: params.platform,
      startDate: params.start,
      endDate: params.end,
    };

    let synced = false;
    if (scope.hasAccounts && await MetaMetricsRepository.count(filters) === 0) {
      await this.syncScope({ brandId: params.brandId, agency: params.agency, start: params.start, end: params.end });
      synced = true;
    }

    const [summary, byPlatform, byBrand, organic, topPosts] = await Promise.all([
      MetaMetricsRepository.getSummary(filters),
      MetaMetricsRepository.getByPlatform(filters),
      MetaMetricsRepository.getByBrand(filters),
      MetaMetricsRepository.getOrganic(scope.clients, params.start, params.end),
      MetaMetricsRepository.getTopPosts(scope.clients, params.start, params.end),
    ]);

    return {
      scope: {
        brandId: params.brandId || 'all',
        agency: params.agency || 'all',
        brandCount: scope.brands.length,
        accountCount: scope.accountCount,
      },
      period: { start: params.start, end: params.end },
      synced,
      hasAccounts: scope.hasAccounts,
      hasData: summary.records > 0 || (topPosts.posts || 0) > 0,
      summary: { ...summary, posts: topPosts.posts || 0 },
      byPlatform,
      byBrand,
      organic,
      topPosts: { byReach: topPosts.byReach, byEngagement: topPosts.byEngagement },
    };
  }

  private emptyReport(
    params: { brandId?: string; agency?: string; start: string; end: string },
    scope: { brands: any[]; accountCount: number; hasAccounts: boolean },
  ) {
    return {
      scope: {
        brandId: params.brandId || 'all',
        agency: params.agency || 'all',
        brandCount: scope.brands.length,
        accountCount: scope.accountCount,
      },
      period: { start: params.start, end: params.end },
      synced: false,
      hasAccounts: scope.hasAccounts,
      hasData: false,
      summary: {
        spend: 0,
        reach: 0,
        impressions: 0,
        clicks: 0,
        conversions: 0,
        engagements: 0,
        records: 0,
        posts: 0,
        cpm: 0,
        ctr: 0,
        cpc: 0,
        cost_per_result: 0,
        engagement_rate: 0,
      },
      byPlatform: [],
      byBrand: [],
      organic: { facebook: { followers: 0, new_followers: 0 }, instagram: { followers: 0, new_followers: 0 } },
      topPosts: { byReach: [], byEngagement: [] },
    };
  }

  async getGeo(params: { brandId?: string; agency?: string; start: string; end: string; device?: string }) {
    const scope = await this.resolveScope({ brandId: params.brandId, agency: params.agency });
    return MetaMetricsRepository.getGeo({
      clients: scope.clients,
      startDate: params.start,
      endDate: params.end,
      device: params.device,
    });
  }

  async getDevices(params: { brandId?: string; agency?: string; start: string; end: string }) {
    const scope = await this.resolveScope({ brandId: params.brandId, agency: params.agency });
    return MetaMetricsRepository.getDevices({
      clients: scope.clients,
      startDate: params.start,
      endDate: params.end,
    });
  }

  async listBrands(agency?: string) {
    const where: any = { active: true };
    if (agency && agency !== 'all') where.agency = agency;
    const brands = await prisma.brand.findMany({
      where,
      include: { metaAccounts: true, socialAccounts: { where: { network: 'facebook' } } },
      orderBy: [{ agency: 'asc' }, { name: 'asc' }],
    });

    return brands.map((brand: any) => ({
      id: brand.id,
      slug: brand.slug,
      name: brand.name,
      agency: brand.agency,
      metaAccountCount: this.countBrandAccounts(brand),
      lastSyncedAt: [...brand.metaAccounts, ...brand.socialAccounts]
        .map((account: any) => account.last_synced_at)
        .filter(Boolean)
        .sort()
        .at(-1) || null,
    }));
  }

  private async resolveScope(params: { brandId?: string; agency?: string }) {
    const where: any = { active: true };
    if (params.agency && params.agency !== 'all') where.agency = params.agency;
    if (params.brandId && params.brandId !== 'all') {
      where.OR = [{ id: params.brandId }, { slug: params.brandId }];
    }

    const brands = await prisma.brand.findMany({
      where,
      include: { metaAccounts: true, socialAccounts: { where: { network: 'facebook' } } },
      orderBy: { name: 'asc' },
    });

    if (params.brandId && params.brandId !== 'all' && brands.length === 0) {
      throw new Error(`Marca "${params.brandId}" no encontrada`);
    }

    const accounts = brands.flatMap((brand: any) => [
      ...brand.metaAccounts,
      ...brand.socialAccounts.map((account: any) => ({ ...account, page_name: account.display_name })),
    ]);
    const clients = accounts.map((account: any) => account.page_name).filter(Boolean);
    return {
      brands,
      brandIds: brands.map(brand => brand.id),
      clients,
      accountCount: accounts.length,
      hasAccounts: accounts.length > 0,
    };
  }

  private async fetchAdInsights(adAccountId: string, accessToken: string, start: string, end: string): Promise<any[]> {
    return this.fetchAllInsights(adAccountId, accessToken, AD_FIELDS, {
      level: 'ad',
      time_range: { since: start, until: end },
      time_increment: 1,
      breakdowns: ['publisher_platform'],
      limit: 100,
    });
  }

  private async fetchAdInsightsGeo(adAccountId: string, accessToken: string, start: string, end: string): Promise<any[]> {
    return this.fetchAllInsights(adAccountId, accessToken, GEO_FIELDS, {
      level: 'account',
      time_range: { since: start, until: end },
      time_increment: 1,
      breakdowns: ['country', 'device_platform'],
      limit: 100,
    });
  }

  private async fetchAllInsights(adAccountId: string, accessToken: string, fields: string[], params: any): Promise<any[]> {
    const api = FacebookAdsApi.init(accessToken);
    const account = new AdAccount(normalizeAdAccountId(adAccountId), undefined, undefined, api);
    const rows: any[] = [];
    let cursor = await account.getInsights(fields, params);

    while (true) {
      rows.push(...Array.from(cursor).map((item: any) => item.exportAllData ? item.exportAllData() : item));
      if (!cursor.hasNext()) break;
      cursor = await cursor.next();
    }

    return rows;
  }

  private async getBrandMetaSyncAccounts(brandId: string): Promise<MetaSyncAccount[]> {
    const [metaAccounts, socialAccounts] = await Promise.all([
      MetaAccountRepository.findByBrand(brandId),
      SocialAccountRepository.findAll({ network: 'facebook', brandId }),
    ]);

    const byPage = new Map<string, MetaSyncAccount>();
    for (const account of metaAccounts) {
      byPage.set(account.page_id, {
        id: account.id,
        brandId: account.brandId,
        page_id: account.page_id,
        page_name: account.page_name,
        ad_account_id: account.ad_account_id,
        source: 'meta_accounts',
      });
    }
    for (const account of socialAccounts) {
      if (!byPage.has(account.external_id)) {
        byPage.set(account.external_id, {
          id: account.id,
          brandId: account.brandId!,
          page_id: account.external_id,
          page_name: account.display_name,
          ad_account_id: account.ad_account_id,
          access_token: account.access_token,
          source: 'social_accounts',
        });
      }
    }
    return Array.from(byPage.values());
  }

  private countBrandAccounts(brand: any): number {
    const pages = new Set<string>();
    for (const account of brand.metaAccounts || []) pages.add(account.page_id);
    for (const account of brand.socialAccounts || []) pages.add(account.external_id);
    return pages.size;
  }
}
