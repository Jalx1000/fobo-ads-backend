import { TiktokBusinessMetricInput } from './tiktok-business.repository';

export interface TiktokDemographicInput {
  advertiser_id: string;
  brandId?: string | null;
  date: string;
  dimension: string;
  value: string;
  impressions: number;
  spend: number;
  clicks: number;
  conversions: number;
  reach: number;
}

function num(value: any): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export class TiktokBusinessMetricsTransformer {
  static transform(rows: any[], clientName: string): TiktokBusinessMetricInput[] {
    return rows.map((row) => {
      const m = row.metrics || row;
      const d = row.dimensions || row;

      const spend       = num(m.spend);
      const impressions = num(m.impressions);
      const clicks      = num(m.clicks);
      const conversions = num(m.conversion ?? m.conversions ?? m.total_conversion);
      const reach       = num(m.reach);
      const cpm         = num(m.cpm) || (impressions > 0 ? (spend / impressions) * 1000 : 0);
      const ctr         = num(m.ctr) || (impressions > 0 ? (clicks / impressions) * 100 : 0);
      const costPerResult = num(m.cost_per_conversion ?? m.cost_per_result) || (conversions > 0 ? spend / conversions : 0);

      const likes           = num(m.likes);
      const comments        = num(m.comments);
      const shares          = num(m.shares);
      const follows         = num(m.follows);
      const profile_visits  = num(m.profile_visits);

      return {
        client: clientName,
        type: 'ad',
        date: String(d.stat_time_day || m.stat_time_day || '').split(' ')[0] || 'Unknown',
        campaign:  m.campaign_name  || d.campaign_name  || d.campaign_id  || 'Unknown',
        adset:     m.adgroup_name   || d.adgroup_name   || d.adgroup_id   || '',
        ad:        m.ad_name        || d.ad_name        || d.ad_id        || '',
        ad_id:     String(d.ad_id   || m.ad_id          || ''),
        objective: m.objective_type || d.objective_type || null,
        content:   m.ad_text        || m.content        || null,
        image_url: m.image_url      || null,
        permalink: m.permalink      || null,
        impressions,
        reach,
        clicks,
        ctr,
        cpm,
        spend,
        conversions,
        engagements: likes + comments + shares + follows + profile_visits,
        cost_per_result: costPerResult,
        // new fields
        video_plays:        num(m.video_play_actions),
        video_watched_2s:   num(m.video_watched_2s),
        video_watched_6s:   num(m.video_watched_6s),
        video_views_p25:    num(m.video_views_p25),
        video_views_p50:    num(m.video_views_p50),
        video_views_p75:    num(m.video_views_p75),
        video_views_p100:   num(m.video_views_p100),
        average_video_play: num(m.average_video_play),
        frequency:          num(m.frequency),
        profile_visits,
        followers_gained:   num(m.followers),
        likes,
        comments,
        shares,
      };
    });
  }

  static transformDemographics(
    rows: any[],
    advertiserId: string,
    dimension: 'age' | 'gender' | 'country',
    brandId?: string | null,
  ): TiktokDemographicInput[] {
    const dimensionKey = dimension === 'country' ? 'country_code' : dimension;
    return rows
      .filter(row => {
        const d = row.dimensions || row;
        return d[dimensionKey] && d.stat_time_day;
      })
      .map(row => {
        const m = row.metrics || row;
        const d = row.dimensions || row;
        return {
          advertiser_id: advertiserId,
          brandId:       brandId ?? null,
          date:          String(d.stat_time_day || '').split(' ')[0],
          dimension,
          value:         String(d[dimensionKey]),
          impressions:   Math.round(num(m.impressions)),
          spend:         num(m.spend),
          clicks:        Math.round(num(m.clicks)),
          conversions:   Math.round(num(m.conversion ?? m.conversions ?? 0)),
          reach:         Math.round(num(m.reach)),
        };
      });
  }
}
