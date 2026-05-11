export interface MetaMetricInput {
  brandId?: string | null;
  meta_account_id?: string | null;
  ad_account_id?: string | null;
  client: string;
  platform?: string;
  type?: string;
  date: string;
  campaign?: string | null;
  adset?: string | null;
  ad?: string | null;
  ad_id?: string | null;
  objective?: string | null;
  image_url?: string | null;
  impressions?: number;
  reach?: number;
  clicks?: number;
  ctr?: number;
  cpm?: number;
  spend?: number;
  conversions?: number;
  engagements?: number;
  cost_per_result?: number;
  actions_json?: any[];
}

// Default conversion action_types used when no brand config exists
export const DEFAULT_CONVERSION_ACTIONS = [
  'lead',
  'onsite_conversion.lead_grouped',
  'onsite_conversion.messaging_conversation_started',
  'onsite_conversion.messaging_conversation_started_7d',
];

function numberValue(value: any): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function actionValue(actions: any[] | undefined, actionTypes: string[]): number {
  if (!Array.isArray(actions)) return 0;
  return actions
    .filter((action) => actionTypes.includes(action.action_type))
    .reduce((sum, action) => sum + numberValue(action.value), 0);
}

export class MetaMetricsTransformer {
  static transformAds(
    rows: any[],
    context: {
      brandId?: string | null;
      metaAccountId?: string | null;
      adAccountId?: string | null;
      clientName: string;
      conversionActionTypes?: string[];
    },
  ): MetaMetricInput[] {
    const conversionTypes = context.conversionActionTypes ?? DEFAULT_CONVERSION_ACTIONS;
    return rows.map((row) => {
      const spend = numberValue(row.spend);
      const impressions = numberValue(row.impressions);
      const clicks = numberValue(row.clicks);
      const rawActions: any[] = Array.isArray(row.actions) ? row.actions : [];
      const conversions = actionValue(rawActions, conversionTypes);
      const engagements = actionValue(rawActions, [
        'post_engagement',
        'page_engagement',
        'post_reaction',
        'comment',
        'post',
        'onsite_conversion.post_save',
      ]);

      return {
        brandId: context.brandId ?? null,
        meta_account_id: context.metaAccountId ?? null,
        ad_account_id: context.adAccountId ?? null,
        client: context.clientName,
        platform: row.publisher_platform || 'all',
        type: 'ad',
        date: row.date_start || row.date_stop || '',
        campaign: row.campaign_name || 'Unknown',
        adset: row.adset_name || '',
        ad: row.ad_name || '',
        ad_id: row.ad_id || '',
        objective: row.objective || null,
        image_url: row.ad_creative_image_url || null,
        impressions,
        reach: numberValue(row.reach),
        clicks,
        ctr: numberValue(row.ctr) || (impressions > 0 ? (clicks / impressions) * 100 : 0),
        cpm: numberValue(row.cpm) || (impressions > 0 ? (spend / impressions) * 1000 : 0),
        spend,
        conversions,
        engagements,
        cost_per_result: conversions > 0 ? spend / conversions : 0,
        actions_json: rawActions,
      };
    });
  }

  static transformGeoInsights(
    rows: any[],
    clientName: string,
  ): Array<{
    source: string;
    client: string;
    date: string;
    country: string;
    device_platform: string;
    impressions: number;
    reach: number;
    clicks: number;
    spend: number;
  }> {
    return rows.map((row) => ({
      source: 'meta',
      client: clientName,
      date: row.date_start || row.date_stop || '',
      country: String(row.country || '').toUpperCase(),
      device_platform: MetaMetricsTransformer.normalizeDevice(row.device_platform),
      impressions: numberValue(row.impressions),
      reach: numberValue(row.reach),
      clicks: numberValue(row.clicks),
      spend: numberValue(row.spend),
    }));
  }

  static transformCountryInsights(rows: any[], clientName: string) {
    return rows.map((row) => ({
      source: 'meta',
      client: clientName,
      date: row.date_start || row.date_stop || '',
      country: String(row.country || '').toUpperCase(),
      device_platform: 'all',
      impressions: numberValue(row.impressions),
      reach: numberValue(row.reach),
      clicks: numberValue(row.clicks),
      spend: numberValue(row.spend),
    }));
  }

  static transformDeviceInsights(rows: any[], clientName: string) {
    return rows.map((row) => ({
      source: 'meta',
      client: clientName,
      date: row.date_start || row.date_stop || '',
      country: '',
      device_platform: MetaMetricsTransformer.normalizeDevice(row.device_platform),
      impressions: numberValue(row.impressions),
      reach: numberValue(row.reach),
      clicks: numberValue(row.clicks),
      spend: numberValue(row.spend),
    }));
  }

  private static normalizeDevice(raw: string | undefined): string {
    if (!raw) return 'unknown';
    const value = raw.toLowerCase();
    if (value === 'desktop') return 'desktop';
    if (value === 'connected_tv') return 'connected_tv';
    if (value.startsWith('mobile')) return 'mobile';
    return 'unknown';
  }
}
