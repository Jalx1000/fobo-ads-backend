export class PostsTransformer {
  static normalizeFacebookPost(post: any, insights: any[], clientName: string): any {
    const impressions = insights.find((i: any) => i.name === 'post_impressions')?.values?.[0]?.value || 0;
    const reach = insights.find((i: any) => i.name === 'post_impressions_unique')?.values?.[0]?.value || 0;
    const engagedUsers = insights.find((i: any) => i.name === 'post_engaged_users')?.values?.[0]?.value || 0;
    const clicks = insights.find((i: any) => i.name === 'post_clicks')?.values?.[0]?.value || 0;
    const videoViews = insights.find((i: any) => i.name === 'post_video_views')?.values?.[0]?.value || 0;

    // "Vistas" para Facebook es post_impressions, o video_views si es video
    const totalViews = post.type === 'video' ? Number(videoViews) : Number(impressions);

    const likes = post.reactions?.summary?.total_count || 0;
    const comments = post.comments?.summary?.total_count || 0;
    const shares = post.shares?.count || 0;
    const engagements = likes + comments + shares + Number(engagedUsers);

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
      impressions: totalViews, // Mapeado como 'Vistas'
      reach: Number(reach),      // Mapeado como 'Alcance'
      engagements: engagements,
      likes: likes,
      comments: comments,
      shares: shares,
      clicks: Number(clicks),
      engagement_rate: totalViews > 0 ? (engagements / totalViews) * 100 : 0 // 'Tasa part.'
    };
  }

  static normalizeInstagramPost(media: any, insights: any[], clientName: string): any {
    const impressions = insights.find((i: any) => i.name === 'impressions')?.values?.[0]?.value || 0;
    const reach = insights.find((i: any) => i.name === 'reach')?.values?.[0]?.value || 0;
    const engagement = insights.find((i: any) => i.name === 'engagement')?.values?.[0]?.value || 0;
    const videoViews = insights.find((i: any) => i.name === 'video_views')?.values?.[0]?.value || 0;

    // "Vistas" para Instagram es impressions, o video_views si es video/reel
    const totalViews = (media.media_type === 'VIDEO' || media.media_type === 'REELS') ? Number(videoViews) : Number(impressions);

    const likes = media.like_count || 0;
    const ig_comments = media.comments_count || 0;
    const engagements = Number(engagement) || (likes + ig_comments);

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
      impressions: totalViews, // Mapeado como 'Vistas'
      reach: Number(reach),      // Mapeado como 'Alcance'
      engagements: engagements,
      likes: likes,
      comments: ig_comments,
      shares: 0,
      clicks: 0,
      engagement_rate: totalViews > 0 ? (engagements / totalViews) * 100 : 0 // 'Tasa part.'
    };
  }
}
