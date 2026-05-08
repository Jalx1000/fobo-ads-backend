import { TiktokBusinessMetricInput } from './tiktok-business.repository';

function numberValue(value: any): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export class TiktokBusinessMetricsTransformer {
  static transform(rows: any[], clientName: string): TiktokBusinessMetricInput[] {
    return rows.map((row) => {
      const metrics = row.metrics || row;
      const dimensions = row.dimensions || row;

      const spend = numberValue(metrics.spend);
      const impressions = numberValue(metrics.impressions);
      const clicks = numberValue(metrics.clicks);
      const conversions = numberValue(metrics.conversion ?? metrics.conversions ?? metrics.total_conversion);
      const reach = numberValue(metrics.reach);
      const cpm = numberValue(metrics.cpm) || (impressions > 0 ? (spend / impressions) * 1000 : 0);
      const ctr = numberValue(metrics.ctr) || (impressions > 0 ? (clicks / impressions) * 100 : 0);
      const costPerResult =
        numberValue(metrics.cost_per_conversion ?? metrics.cost_per_result) ||
        (conversions > 0 ? spend / conversions : 0);

      return {
        client: clientName,
        type: 'ad',
        date: String(dimensions.stat_time_day || metrics.stat_time_day || '').split(' ')[0] || 'Unknown',
        campaign: metrics.campaign_name || dimensions.campaign_name || dimensions.campaign_id || 'Unknown',
        adset: metrics.adgroup_name || dimensions.adgroup_name || dimensions.adgroup_id || '',
        ad: metrics.ad_name || dimensions.ad_name || dimensions.ad_id || '',
        ad_id: String(dimensions.ad_id || metrics.ad_id || ''),
        objective: metrics.objective_type || dimensions.objective_type || null,
        content: metrics.ad_text || metrics.content || null,
        image_url: metrics.image_url || null,
        permalink: metrics.permalink || null,
        impressions,
        reach,
        clicks,
        ctr,
        cpm,
        spend,
        conversions,
        engagements:
          numberValue(metrics.likes) +
          numberValue(metrics.comments) +
          numberValue(metrics.shares) +
          numberValue(metrics.follows) +
          numberValue(metrics.profile_visits),
        cost_per_result: costPerResult,
      };
    });
  }
}
