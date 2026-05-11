import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';
import { MetricGeoRepository } from '../metrics/metrics.geo.repository';
import { MetaAdAccountRepository } from '../meta/meta-ad-account.repository';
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

// Campaign-level fields: no platform breakdown, no time_increment → reach is deduplicated
const CAMPAIGN_FIELDS = [
  AdsInsights.Fields.campaign_name,
  AdsInsights.Fields.impressions,
  AdsInsights.Fields.reach,
  AdsInsights.Fields.clicks,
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
  brandId?: string | null;
  meta_account_id?: string | null;
  name?: string | null;
  ad_account_id: string;
  access_token: string;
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
  async syncBrandData(brandId: string, start: string, end: string) {
    validateDate(start, 'start');
    validateDate(end, 'end');

    const accounts = await this.getBrandMetaSyncAccounts(brandId);
    if (!accounts.length) {
      throw new Error(`La marca ${brandId} no tiene cuentas Meta conectadas. Conecta una cuenta primero.`);
    }

    // Load brand report config to use the configured conversion action types
    const reportConfig = await (prisma as any).brandReportConfig.findUnique({ where: { brandId } });
    const conversionActionTypes: string[] | undefined =
      reportConfig?.conversion_action_types
        ? (Array.isArray(reportConfig.conversion_action_types)
            ? reportConfig.conversion_action_types
            : JSON.parse(reportConfig.conversion_action_types as string))
        : undefined;

    let adsRecords = 0;
    let geoRecords = 0;

    for (const account of accounts) {
      const token = account.access_token;
      if (!token) continue;
      const clientName = account.name || account.ad_account_id;

      try {
        const adsData = await this.fetchAdInsights(account.ad_account_id, token, start, end);
        const transformed = MetaMetricsTransformer.transformAds(adsData, {
          brandId: account.brandId ?? brandId,
          metaAccountId: account.meta_account_id ?? null,
          adAccountId: account.ad_account_id,
          clientName,
          conversionActionTypes,
        });
        adsRecords += await MetaMetricsRepository.upsertMetrics(transformed);
      } catch (error: any) {
        logger.error(`[meta-metrics] Ads sync fallo para ${clientName} (${account.ad_account_id}): ${error.message}`);
      }

      // Campaign-level reach: deduplicated across ads and days — stored separately
      try {
        const campaignData = await this.fetchCampaignLevelInsights(account.ad_account_id, token, start, end);
        await MetaMetricsRepository.upsertCampaignStats(
          campaignData,
          account.ad_account_id,
          account.brandId ?? brandId,
          clientName,
          conversionActionTypes,
        );
        logger.info(`[meta-metrics] Campaign-level reach: ${campaignData.length} campañas para ${clientName}`);
      } catch (error: any) {
        logger.error(`[meta-metrics] Campaign-level reach fallo para ${clientName}: ${error.message}`);
      }

      try {
        const [countryData, deviceData] = await Promise.all([
          this.fetchAdInsightsCountry(account.ad_account_id, token, start, end),
          this.fetchAdInsightsDevice(account.ad_account_id, token, start, end),
        ]);
        const geoItems = [
          ...MetaMetricsTransformer.transformCountryInsights(countryData, clientName),
          ...MetaMetricsTransformer.transformDeviceInsights(deviceData, clientName),
        ];
        await MetricGeoRepository.upsertMany(geoItems);
        geoRecords += geoItems.length;
      } catch (error: any) {
        logger.error(`[meta-metrics] Geo sync fallo para ${clientName} (${account.ad_account_id}): ${error.message}`);
      }

      await MetaAdAccountRepository.updateLastSynced(account.id);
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

    const [summary, byPlatform, byBrand, campaigns, monthly, organic, topPosts] = await Promise.all([
      MetaMetricsRepository.getSummary(filters),
      MetaMetricsRepository.getByPlatform(filters),
      MetaMetricsRepository.getByBrand(filters),
      MetaMetricsRepository.getCampaigns(filters),
      MetaMetricsRepository.getMonthly(filters),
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
      synced: false,
      hasAccounts: scope.hasAccounts,
      hasData: summary.records > 0 || (topPosts.posts || 0) > 0,
      summary: { ...summary, posts: topPosts.posts || 0 },
      byPlatform,
      byBrand,
      campaigns,
      monthly,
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
    const agencyFilter = agency && agency !== 'all'
      ? prisma.$queryRaw<any[]>`
        SELECT
          b.id, b.slug, b.name, b.agency,
          COUNT(maa.id)::int AS "metaAccountCount",
          MAX(maa."last_synced_at") AS "lastSyncedAt"
        FROM "brands" b
        LEFT JOIN "meta_ad_accounts" maa ON maa."brandId" = b.id
        WHERE b.active = true AND b.agency = ${agency}
        GROUP BY b.id
        ORDER BY b.agency ASC NULLS LAST, b.name ASC
      `
      : prisma.$queryRaw<any[]>`
        SELECT
          b.id, b.slug, b.name, b.agency,
          COUNT(maa.id)::int AS "metaAccountCount",
          MAX(maa."last_synced_at") AS "lastSyncedAt"
        FROM "brands" b
        LEFT JOIN "meta_ad_accounts" maa ON maa."brandId" = b.id
        WHERE b.active = true
        GROUP BY b.id
        ORDER BY b.agency ASC NULLS LAST, b.name ASC
      `;
    const brands = await agencyFilter;

    return brands.map((brand: any) => ({
      id: brand.id,
      slug: brand.slug,
      name: brand.name,
      agency: brand.agency,
      metaAccountCount: brand.metaAccountCount || 0,
      lastSyncedAt: brand.lastSyncedAt || null,
    }));
  }

  private async resolveScope(params: { brandId?: string; agency?: string }) {
    const where: any = { active: true };
    if (params.agency && params.agency !== 'all') where.agency = params.agency;
    if (params.brandId && params.brandId !== 'all') {
      where.OR = [{ id: params.brandId }, { slug: params.brandId }];
    }

    const brands = await prisma.brand.findMany({ where, orderBy: { name: 'asc' } });

    if (params.brandId && params.brandId !== 'all' && brands.length === 0) {
      throw new Error(`Marca "${params.brandId}" no encontrada`);
    }

    const accountGroups = await Promise.all(
      brands.map((brand: any) => MetaAdAccountRepository.findByBrand(brand.id))
    );
    const accounts = accountGroups.flat();
    const clients = accounts.map((account: any) => account.name || account.ad_account_id).filter(Boolean);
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

  private async fetchAdInsightsCountry(adAccountId: string, accessToken: string, start: string, end: string): Promise<any[]> {
    return this.fetchAllInsights(adAccountId, accessToken, GEO_FIELDS, {
      level: 'account',
      time_range: { since: start, until: end },
      time_increment: 1,
      breakdowns: ['country'],
      limit: 100,
    });
  }

  private async fetchAdInsightsDevice(adAccountId: string, accessToken: string, start: string, end: string): Promise<any[]> {
    return this.fetchAllInsights(adAccountId, accessToken, GEO_FIELDS, {
      level: 'account',
      time_range: { since: start, until: end },
      time_increment: 1,
      breakdowns: ['device_platform'],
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

  // Fetch at campaign level — single row per campaign for the entire date range.
  // reach here is deduplicated across all ads and all days in the period.
  private async fetchCampaignLevelInsights(
    adAccountId: string,
    accessToken: string,
    start: string,
    end: string,
  ): Promise<any[]> {
    return this.fetchAllInsights(adAccountId, accessToken, CAMPAIGN_FIELDS, {
      level: 'campaign',
      time_range: { since: start, until: end },
      // No time_increment → Meta returns one row per campaign for the full period
      limit: 200,
    });
  }

  private async getBrandMetaSyncAccounts(brandId: string): Promise<MetaSyncAccount[]> {
    return (await MetaAdAccountRepository.findByBrand(brandId)).map((account: any) => ({
      id: account.id,
      brandId: account.brandId,
      meta_account_id: account.meta_account_id,
      name: account.name,
      ad_account_id: account.ad_account_id,
      access_token: account.access_token,
    }));
  }

  // ── REPORT CONFIG ──────────────────────────────────────────────────────

  async getReportConfig(brandId: string) {
    const config = await (prisma as any).brandReportConfig.findUnique({ where: { brandId } });
    return config ?? null;
  }

  async saveReportConfig(brandId: string, data: {
    conversion_action_types?: string[];
    kpi_cards?: any[];
    layout?: string;
  }) {
    return (prisma as any).brandReportConfig.upsert({
      where: { brandId },
      create: { brandId, ...data },
      update: { ...data, updatedAt: new Date() },
    });
  }

  async getAvailableActions(brandId: string, start?: string, end?: string): Promise<any[]> {
    const where: any = { brandId };
    if (start) where.date = { ...where.date, gte: start };
    if (end)   where.date = { ...where.date, lte: end };

    const rows = await (prisma as any).metaMetric.findMany({
      where,
      select: { actions_json: true },
      take: 500,
    });

    const actionMap = new Map<string, number>();
    for (const row of rows) {
      const actions: any[] = Array.isArray(row.actions_json) ? row.actions_json : [];
      for (const action of actions) {
        if (!action.action_type) continue;
        actionMap.set(action.action_type, (actionMap.get(action.action_type) || 0) + Number(action.value || 0));
      }
    }

    return [...actionMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([action_type, total]) => ({ action_type, total: Math.round(total) }));
  }
}
