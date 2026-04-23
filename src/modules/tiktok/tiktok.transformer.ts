import { Prisma } from '@prisma/client';

export class TiktokTransformer {
  static transform(data: any[], clientName: string = 'TikTok Ads'): Prisma.MetricCreateManyInput[] {
    return data.map((item) => {
      const spend = Number(item.spend) || 0;
      const conversions = Number(item.conversion) || Number(item.total_conversion) || 0;
      const cost_per_result = conversions > 0 ? spend / conversions : 0;

      const likes = Number(item.likes) || 0;
      const comments = Number(item.comments) || 0;
      const shares = Number(item.shares) || 0;
      const follows = Number(item.follows) || 0;
      const profile_visits = Number(item.profile_visits) || 0;
      const engagements = likes + comments + shares + follows + profile_visits;

      const impressions = Number(item.impressions) || 0;
      const cpm = Number(item.cpm) || (impressions > 0 ? (spend / impressions) * 1000 : 0);

      return {
        source: 'tiktok',
        client: clientName,
        date: item.stat_time_day ? item.stat_time_day.split(' ')[0] : 'Unknown',
        campaign: item.campaign_name || 'Unknown',
        adset: item.adgroup_name || '',
        ad: item.ad_name || '',
        ad_id: item.ad_id || '',
        objective: item.objective_type || null,
        image_url: item.image_url || '',
        impressions,
        reach: Number(item.reach) || 0,
        clicks: Number(item.clicks) || 0,
        ctr: Number(item.ctr) || (impressions > 0 ? Number(item.clicks) / impressions : 0),
        cpm,
        spend,
        conversions,
        engagements,
        cost_per_result,
      };
    });
  }
}
