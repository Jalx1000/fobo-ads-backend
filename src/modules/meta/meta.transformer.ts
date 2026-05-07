import { Prisma } from '@prisma/client';

/** Normaliza los device_platform que devuelve Meta a valores canónicos de FOBO. */
function normalizeDevice(raw: string | undefined): string {
  if (!raw) return 'unknown';
  const v = raw.toLowerCase();
  if (v === 'desktop') return 'desktop';
  if (v === 'connected_tv') return 'connected_tv';
  if (v.startsWith('mobile')) return 'mobile';
  return 'unknown';
}

export class MetaTransformer {
  /**
   * Transforma insights geo (breakdown country+device_platform) al formato MetricGeo.
   */
  static transformGeoInsights(
    data: any[],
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
    return data.map((item) => ({
      source: 'meta',
      client: clientName,
      date: item.date_start || item.date_stop || '',
      country: (item.country || '').toUpperCase(),
      device_platform: normalizeDevice(item.device_platform),
      impressions: Number(item.impressions) || 0,
      reach: Number(item.reach) || 0,
      clicks: Number(item.clicks) || 0,
      spend: Number(item.spend) || 0,
    }));
  }

  /**
   * Transforma insights de anuncios de Meta al formato unificado de FOBO
   */
  static transformAds(data: any[], clientName: string): Prisma.MetricCreateManyInput[] {
    return data.map((item) => {
      const actions: any[] = item.actions || [];
      const conversationAction = actions.find(
        (a) => a.action_type === 'onsite_conversion.messaging_conversation_started' || 
               a.action_type === 'onsite_conversion.messaging_conversation_started_7d'
      );
      
      const conversions = conversationAction ? Number(conversationAction.value) : 0;
      const spend = Number(item.spend) || 0;
      const cost_per_conversation = conversions > 0 ? spend / conversions : 0;

      return {
        source: 'meta',
        platform: item.publisher_platform || 'all',
        client: clientName,
        type: 'ad',
        date: item.date_start,
        campaign: item.campaign_name || 'Unknown',
        adset: item.adset_name || '',
        ad: item.ad_name || '',
        ad_id: item.ad_id || '',
        image_url: item.ad_creative_image_url || '',
        impressions: Number(item.impressions) || 0,
        reach: Number(item.reach) || 0,
        clicks: Number(item.clicks) || 0,
        ctr: Number(item.ctr) || 0,
        spend: spend,
        conversions: conversions,
        cost_per_result: cost_per_conversation,
      };
    });
  }

  /**
   * Normaliza un post de Facebook al formato de la tabla 'posts'
   */
  static normalizeFacebookPost(post: any, insights: any[], clientName: string): any {
    const impressionsObj = insights.find((i: any) => i.name === 'post_impressions');
    const reachObj = insights.find((i: any) => i.name === 'post_impressions_unique');
    const engagedUsersObj = insights.find((i: any) => i.name === 'post_engaged_users');
    
    const impressions = impressionsObj?.values?.[0]?.value || 0;
    const reach = reachObj?.values?.[0]?.value || 0;
    const engagedUsers = engagedUsersObj?.values?.[0]?.value || 0;
    
    return {
      external_id: post.id,
      source: 'facebook',
      platform: 'facebook',
      client: clientName,
      title: post.message ? post.message.substring(0, 50) + '...' : 'Facebook Post',
      content: post.message || '',
      author: clientName,
      author_image: null,
      type: 'post',
      status: 'published',
      image_url: post.full_picture || null,
      permalink: post.permalink_url || null,
      published_at: new Date(post.created_time),
      impressions: Number(impressions), // Vistas
      reach: Number(reach),           // Alcance
      engagements: Number(engagedUsers), // Engagement
      clicks: 0,
      engagement_rate: impressions > 0 ? (Number(engagedUsers) / Number(impressions)) * 100 : 0
    };
  }

  /**
   * Normaliza un post de Instagram al formato de la tabla 'posts'
   */
  static normalizeInstagramPost(media: any, insights: any[], clientName: string): any {
    const impressionsObj = insights.find((i: any) => i.name === 'impressions');
    const reachObj = insights.find((i: any) => i.name === 'reach');
    const engagementObj = insights.find((i: any) => i.name === 'engagement');
    const videoViewsObj = insights.find((i: any) => i.name === 'video_views');
    const savedObj = insights.find((i: any) => i.name === 'saved');

    const impressions = impressionsObj?.values?.[0]?.value || 0;
    const reach = reachObj?.values?.[0]?.value || 0;
    const engagement = engagementObj?.values?.[0]?.value || 0;
    const videoViews = videoViewsObj?.values?.[0]?.value || 0;
    const saved = savedObj?.values?.[0]?.value || 0;

    // Engagement IG = engagement nativo (likes+comments) + saves
    const totalEngagement = Number(engagement) + Number(saved);

    // Para videos/reels usamos video_views como vistas, para fotos usamos impressions
    const views = (media.media_type === 'VIDEO' || media.media_type === 'REELS') ? Number(videoViews) : Number(impressions);

    return {
      external_id: media.id,
      source: 'instagram',
      platform: 'instagram',
      client: clientName,
      title: media.caption ? media.caption.substring(0, 50) + '...' : 'Instagram Post',
      content: media.caption || '',
      author: clientName,
      author_image: null,
      type: media.media_type?.toLowerCase() === 'video' ? 'reel' : 'post',
      status: 'published',
      image_url: media.media_url || null,
      permalink: media.permalink || null,
      published_at: new Date(media.timestamp),
      impressions: views,          // Vistas
      reach: Number(reach),        // Alcance
      engagements: totalEngagement, // Engagement
      clicks: 0,
      engagement_rate: views > 0 ? (totalEngagement / views) * 100 : 0
    };
  }
}
