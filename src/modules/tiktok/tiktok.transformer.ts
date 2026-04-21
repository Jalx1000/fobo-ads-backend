import { Prisma } from '@prisma/client';

export class TiktokTransformer {
  static transform(data: any[], clientName: string = 'TikTok Ads'): Prisma.MetricCreateManyInput[] {
    return data.map((item) => {
      const spend = Number(item.spend) || 0;
      const conversions = Number(item.conversion) || Number(item.total_conversion) || 0;
      const cost_per_result = conversions > 0 ? spend / conversions : 0;

      return {
        source: 'tiktok',
        client: clientName,
        date: item.stat_time_day ? item.stat_time_day.split(' ')[0] : 'Unknown', // YYYY-MM-DD
        campaign: item.campaign_name || 'Unknown',
        adset: item.adgroup_name || '',
        ad: item.ad_name || '',
        ad_id: item.ad_id || '',
        image_url: item.image_url || '',
        impressions: Number(item.impressions) || 0,
        reach: Number(item.reach) || 0,
        clicks: Number(item.clicks) || 0,
        ctr: Number(item.ctr) || (Number(item.clicks) / Number(item.impressions)) || 0,
        spend: spend,
        conversions: conversions,
        cost_per_result: cost_per_result,
      };
    });
  }
}
