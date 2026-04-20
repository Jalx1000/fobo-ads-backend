import { Prisma } from '@prisma/client';

export class MetricsTransformer {
  static transform(data: any[]): Prisma.MetricCreateManyInput[] {
    return data.map((item) => {
      // Extraer conversaciones desde actions
      const actions: any[] = item.actions || [];
      const conversationAction = actions.find(
        (a) => a.action_type === 'onsite_conversion.messaging_conversation_started' || 
               a.action_type === 'onsite_conversion.messaging_conversation_started_7d'
      );
      
      const conversations = conversationAction ? Number(conversationAction.value) : 0;
      
      const spend = Number(item.spend) || 0;
      const cost_per_conversation = conversations > 0 ? spend / conversations : 0;

      return {
        source: 'meta',
        platform: item.publisher_platform || 'all',
        date: item.date_start, // Using date_start as the unified 'date'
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
        conversions: conversations,      // Mapped to unified 'conversions'
        cost_per_result: cost_per_conversation, // Mapped to unified 'cost_per_result'
      };
    });
  }
}
