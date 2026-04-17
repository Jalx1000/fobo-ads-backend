import { Prisma } from '@prisma/client';

export class MetricsTransformer {
  static transform(data: any[]): Prisma.MetricCreateManyInput[] {
    return data.map((item) => {
      // Extraer conversaciones desde actions
      const actions: any[] = item.actions || [];
      const conversationAction = actions.find(
        (a) => a.action_type === 'onsite_conversion.messaging_conversation_started'
      );
      
      const conversations = conversationAction ? Number(conversationAction.value) : 0;
      
      const spend = Number(item.spend) || 0;
      const cost_per_conversation = conversations > 0 ? spend / conversations : 0;

      return {
        source: 'meta',
        date: item.date_start, // Using date_start as the unified 'date'
        campaign: item.campaign_name || 'Unknown',
        adset: item.adset_name || '',
        ad: item.ad_name || '',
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
