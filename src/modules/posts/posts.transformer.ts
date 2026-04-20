export class PostsTransformer {
  static normalizeFacebookPost(post: any, insights: any[]): any {
    const impressions = insights.find((i: any) => i.name === 'post_impressions')?.values?.[0]?.value || 0;
    const reach = insights.find((i: any) => i.name === 'post_impressions_unique')?.values?.[0]?.value || 0;
    const engagedUsers = insights.find((i: any) => i.name === 'post_engaged_users')?.values?.[0]?.value || 0;
    const clicks = insights.find((i: any) => i.name === 'post_clicks')?.values?.[0]?.value || 0;

    return {
      source: 'facebook',
      platform: 'facebook',
      client: 'PowerPlate',
      type: 'post',
      date: post.created_time ? post.created_time.split('T')[0] : 'Unknown',
      campaign: null,
      adset: null,
      ad: post.message ? post.message.substring(0, 50) + '...' : 'FB Post',
      ad_id: post.id,
      content: post.message || '',
      image_url: post.full_picture || (post.attachments?.data?.[0]?.media?.image?.src) || null,
      permalink: post.permalink_url || null,
      impressions: Number(impressions),
      reach: Number(reach),
      clicks: Number(clicks),
      ctr: impressions > 0 ? (clicks / impressions) : 0,
      spend: 0,
      conversions: Number(engagedUsers),
      cost_per_result: 0
    };
  }

  static normalizeInstagramPost(media: any, insights: any[]): any {
    const impressions = insights.find((i: any) => i.name === 'impressions')?.values?.[0]?.value || 0;
    const reach = insights.find((i: any) => i.name === 'reach')?.values?.[0]?.value || 0;
    const engagement = insights.find((i: any) => i.name === 'engagement')?.values?.[0]?.value || 0;

    return {
      source: 'instagram',
      platform: 'instagram',
      client: 'PowerPlate',
      type: 'post',
      date: media.timestamp ? media.timestamp.split('T')[0] : 'Unknown',
      campaign: null,
      adset: null,
      ad: media.caption ? media.caption.substring(0, 50) + '...' : 'IG Post',
      ad_id: media.id,
      content: media.caption || '',
      image_url: media.media_url || null,
      permalink: media.permalink || null,
      impressions: Number(impressions),
      reach: Number(reach),
      clicks: 0,
      ctr: 0,
      spend: 0,
      conversions: Number(engagement),
      cost_per_result: 0
    };
  }
}
