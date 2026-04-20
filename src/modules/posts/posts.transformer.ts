export class PostsTransformer {
  static normalizeFacebookPost(post: any, insights: any[], clientName: string): any {
    const impressions = insights.find((i: any) => i.name === 'post_impressions')?.values?.[0]?.value || 0;
    const reach = insights.find((i: any) => i.name === 'post_impressions_unique')?.values?.[0]?.value || 0;
    const engagedUsers = insights.find((i: any) => i.name === 'post_engaged_users')?.values?.[0]?.value || 0;
    const clicks = insights.find((i: any) => i.name === 'post_clicks')?.values?.[0]?.value || 0;

    return {
      external_id: post.id,
      source: 'facebook',
      platform: 'facebook',
      client: clientName,
      title: post.message ? post.message.substring(0, 50) + '...' : 'Facebook Post',
      content: post.message || '',
      author: clientName,
      author_image: null,
      type: post.type || 'post',
      status: post.is_published ? 'published' : 'unpublished',
      image_url: post.full_picture || (post.attachments?.data?.[0]?.media?.image?.src) || null,
      permalink: post.permalink_url || null,
      published_at: new Date(post.created_time),
      impressions: Number(impressions),
      reach: Number(reach),
      engagements: Number(engagedUsers),
      clicks: Number(clicks),
      engagement_rate: impressions > 0 ? (engagedUsers / impressions) * 100 : 0
    };
  }

  static normalizeInstagramPost(media: any, insights: any[], clientName: string): any {
    const impressions = insights.find((i: any) => i.name === 'impressions')?.values?.[0]?.value || 0;
    const reach = insights.find((i: any) => i.name === 'reach')?.values?.[0]?.value || 0;
    const engagement = insights.find((i: any) => i.name === 'engagement')?.values?.[0]?.value || 0;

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
      impressions: Number(impressions),
      reach: Number(reach),
      engagements: Number(engagement),
      clicks: 0,
      engagement_rate: impressions > 0 ? (engagement / impressions) * 100 : 0
    };
  }
}
