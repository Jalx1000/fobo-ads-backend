import { createAxiosClient } from '../../core/utils/axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetricsTransformer } from './meta.transformer';
import { MetaRepository } from './meta.repository';

export class MetaService {
  private apiClient;

  constructor() {
    this.apiClient = createAxiosClient('https://graph.facebook.com');
  }

  async syncMetrics(startDate: string, endDate: string): Promise<any> {
    try {
      logger.info(`Starting Meta metrics sync from ${startDate} to ${endDate}`);
      
      const accountName = await this.getAdAccountName();
      logger.info(`Syncing Ads for account: ${accountName}`);

      const rawData = await this.fetchInsights(startDate, endDate);
      logger.info(`Fetched ${rawData.length} records from Meta API`);

      const transformedData = MetricsTransformer.transform(rawData);
      
      if (transformedData.length > 0) {
        // Asignar el nombre del cliente a cada registro de publicidad
        const enrichedAds = transformedData.map(ad => ({
          ...ad,
          client: accountName
        }));
        await MetaRepository.saveMetrics(enrichedAds);
      } else {
        logger.info('No metrics found to save.');
      }

      // Obtener Tokens de Página dinámicamente
      const pageTokens = await this.getPageAccessTokens();
      logger.info(`Found ${Object.keys(pageTokens).length} page tokens`);

      // Sincronizar métricas orgánicas y posts si están configuradas
      if (config.META_INSTAGRAM_BUSINESS_ID) {
        const pageToken = pageTokens[config.META_PAGE_ID || ''];
        const pageName = await this.getPageName(config.META_PAGE_ID || '', pageToken);
        logger.info(`Syncing Instagram for ${pageName} with token: ${pageToken ? 'FOUND' : 'NOT FOUND'}`);
        await this.syncInstagramMetrics(endDate, pageName, pageToken);
        await this.syncInstagramPosts(pageName, pageToken);
      }

      if (config.META_PAGE_ID) {
        const pageToken = pageTokens[config.META_PAGE_ID];
        const pageName = await this.getPageName(config.META_PAGE_ID, pageToken);
        logger.info(`Syncing Facebook for ${pageName} with token: ${pageToken ? 'FOUND' : 'NOT FOUND'}`);
        await this.syncPageMetrics(endDate, pageName, pageToken);
        await this.syncFacebookPosts(pageName, pageToken);
      }

      return {
        success: true,
        message: `Processed ${transformedData.length} records and organic metrics`,
        count: transformedData.length,
      };
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error syncing Meta metrics: ${message}`);
      throw new Error(message); // Throw a NEW error with only the string message
    }
  }

  private async getPageAccessTokens(): Promise<Record<string, string>> {
    try {
      logger.info('Fetching Page Access Tokens from User Token...');
      const response = await this.apiClient.get('/me/accounts', {
        params: { access_token: config.META_ACCESS_TOKEN, limit: 100 }
      });
      
      const tokens: Record<string, string> = {};
      response.data.data.forEach((page: any) => {
        tokens[page.id] = page.access_token;
      });
      
      return tokens;
    } catch (error: any) {
      logger.error(`Error fetching page tokens: ${error.message}`);
      return {};
    }
  }

  private async getAdAccountName(): Promise<string> {
    try {
      const response = await this.apiClient.get(`/${config.META_AD_ACCOUNT_ID}`, {
        params: { access_token: config.META_ACCESS_TOKEN, fields: 'name' }
      });
      return response.data.name || 'Unknown Ad Account';
    } catch (error: any) {
      logger.error(`Error fetching ad account name: ${error.message}`);
      return 'Unknown Ad Account';
    }
  }

  private async getPageName(pageId: string, pageToken?: string): Promise<string> {
    try {
      const token = pageToken || config.META_ACCESS_TOKEN;
      const response = await this.apiClient.get(`/${pageId}`, {
        params: { access_token: token, fields: 'name' }
      });
      return response.data.name || 'Unknown Page';
    } catch (error: any) {
      logger.error(`Error fetching page name for ${pageId}: ${error.message}`);
      return 'Unknown Page';
    }
  }

  private async syncPageMetrics(date: string, clientName: string, pageToken?: string) {
    try {
      const token = pageToken || config.META_ACCESS_TOKEN;
      logger.info(`Fetching organic metrics for Facebook Page: ${clientName} (${config.META_PAGE_ID})`);
      
      // Obtener total de fans
      const pageRes = await this.apiClient.get(`/${config.META_PAGE_ID}`, {
        params: { access_token: token, fields: 'fan_count' }
      });
      const followersCount = pageRes.data.fan_count || 0;

      // Obtener nuevos fans del día
      const insightsRes = await this.apiClient.get(`/${config.META_PAGE_ID}/insights`, {
        params: {
          access_token: token,
          metric: 'page_fan_adds_unique',
          period: 'day',
          until: date
        }
      });
      
      const newFollowers = insightsRes.data.data?.[0]?.values?.[0]?.value || 0;

      await MetaRepository.saveOrganicMetrics({
        source: 'facebook',
        client: clientName,
        date,
        followers_count: followersCount,
        new_followers: newFollowers
      });
    } catch (error: any) {
      logger.error(`Error syncing FB Page metrics for ${clientName}: ${error.message}`);
    }
  }

  private async syncInstagramMetrics(date: string, clientName: string, pageToken?: string) {
    try {
      const token = pageToken || config.META_ACCESS_TOKEN;
      logger.info(`Fetching organic metrics for Instagram: ${clientName} (${config.META_INSTAGRAM_BUSINESS_ID})`);
      
      // Obtener total de seguidores
      const igRes = await this.apiClient.get(`/${config.META_INSTAGRAM_BUSINESS_ID}`, {
        params: { access_token: token, fields: 'followers_count' }
      });
      const followersCount = igRes.data.followers_count || 0;

      // Obtener nuevos seguidores del día
      const insightsRes = await this.apiClient.get(`/${config.META_INSTAGRAM_BUSINESS_ID}/insights`, {
        params: {
          access_token: token,
          metric: 'follower_count',
          period: 'day',
          until: date
        }
      });
      
      const newFollowers = insightsRes.data.data?.[0]?.values?.[0]?.value || 0;

      await MetaRepository.saveOrganicMetrics({
        source: 'instagram',
        client: clientName,
        date,
        followers_count: followersCount,
        new_followers: newFollowers
      });
    } catch (error: any) {
      logger.error(`Error syncing Instagram metrics for ${clientName}: ${error.message}`);
    }
  }

  private async syncFacebookPosts(clientName: string, pageToken?: string) {
    try {
      const token = pageToken || config.META_ACCESS_TOKEN;
      logger.info(`Fetching posts for Facebook Page: ${clientName} (${config.META_PAGE_ID})`);
      
      // 1. Obtener lista de posts (sin insights para evitar error de deprecación)
      const response = await this.apiClient.get(`/${config.META_PAGE_ID}/posts`, {
        params: {
          access_token: token,
          fields: 'id,message,full_picture,permalink_url,created_time,type,is_published',
          limit: 25
        }
      });

      const rawPosts = response.data.data || [];
      logger.info(`Fetched ${rawPosts.length} raw posts from Facebook for ${clientName}`);

      const posts = [];
      
      // 2. Obtener métricas para cada post individualmente
      for (const p of rawPosts) {
        try {
          const insightsRes = await this.apiClient.get(`/${p.id}/insights`, {
            params: {
              access_token: token,
              metric: 'post_impressions,post_impressions_unique,post_engaged_users,post_clicks'
            }
          });

          const insights = insightsRes.data.data || [];
          const impressions = insights.find((i: any) => i.name === 'post_impressions')?.values?.[0]?.value || 0;
          const reach = insights.find((i: any) => i.name === 'post_impressions_unique')?.values?.[0]?.value || 0;
          const engagements = insights.find((i: any) => i.name === 'post_engaged_users')?.values?.[0]?.value || 0;

          posts.push({
            external_id: p.id,
            source: 'facebook',
            client: clientName,
            type: p.type || 'post',
            status: p.is_published ? 'published' : 'unpublished',
            content: p.message,
            image_url: p.full_picture,
            permalink: p.permalink_url,
            published_at: new Date(p.created_time),
            profile_name: clientName,
            engagements,
            views: impressions,
            reach,
            engagement_rate: impressions > 0 ? (engagements / impressions) * 100 : 0
          });
        } catch (e: any) {
          logger.error(`Error fetching insights for post ${p.id}: ${e.message}`);
          // Guardar el post aunque no tenga métricas
          posts.push({
            external_id: p.id,
            source: 'facebook',
            client: clientName,
            type: p.type || 'post',
            status: p.is_published ? 'published' : 'unpublished',
            content: p.message,
            image_url: p.full_picture,
            permalink: p.permalink_url,
            published_at: new Date(p.created_time),
            profile_name: clientName,
            engagements: 0,
            views: 0,
            reach: 0,
            engagement_rate: 0
          });
        }
      }

      await MetaRepository.savePosts(posts);
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error syncing Facebook posts for ${clientName}: ${message}`);
    }
  }

  private async syncInstagramPosts(clientName: string, pageToken?: string) {
    try {
      const token = pageToken || config.META_ACCESS_TOKEN;
      logger.info(`Fetching media for Instagram: ${clientName} (${config.META_INSTAGRAM_BUSINESS_ID})`);
      const response = await this.apiClient.get(`/${config.META_INSTAGRAM_BUSINESS_ID}/media`, {
        params: {
          access_token: token,
          fields: 'id,caption,media_url,permalink,timestamp,media_type,insights{name,values}'
        }
      });

      const posts = response.data.data.map((p: any) => {
        const insights = p.insights?.data || [];
        const impressions = insights.find((i: any) => i.name === 'impressions')?.values?.[0]?.value || 0;
        const reach = insights.find((i: any) => i.name === 'reach')?.values?.[0]?.value || 0;
        const engagements = insights.find((i: any) => i.name === 'engagement')?.values?.[0]?.value || 0;
        const videoViews = insights.find((i: any) => i.name === 'video_views')?.values?.[0]?.value || 0;

        return {
          external_id: p.id,
          source: 'instagram',
          client: clientName,
          type: p.media_type?.toLowerCase() || 'post',
          status: 'published',
          content: p.caption,
          image_url: p.media_url,
          permalink: p.permalink,
          published_at: new Date(p.timestamp),
          profile_name: clientName,
          engagements,
          views: p.media_type === 'VIDEO' ? videoViews : impressions,
          reach,
          engagement_rate: impressions > 0 ? (engagements / impressions) * 100 : 0
        };
      });

      await MetaRepository.savePosts(posts);
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error syncing Instagram posts for ${clientName}: ${message}`);
    }
  }

  private async fetchInsights(startDate: string, endDate: string): Promise<any[]> {
    let allData: any[] = [];
    let url = `/${config.META_API_VERSION}/${config.META_AD_ACCOUNT_ID}/insights`;

    const params = {
      access_token: config.META_ACCESS_TOKEN,
      fields: 'ad_id,ad_name,adset_name,campaign_name,impressions,reach,clicks,ctr,spend,actions',
      action_breakdowns: 'action_type',
      breakdowns: 'publisher_platform',
      time_range: JSON.stringify({ since: startDate, until: endDate }),
      level: 'ad',
    };

    logger.debug(`Fetching initial insights page for ${config.META_AD_ACCOUNT_ID}`);
    let response = await this.apiClient.get(url, { params });

    // Obtener creativos por separado para las imágenes
    const creativesMap = await this.fetchAdCreatives();

    while (true) {
      if (response.data && response.data.data) {
        logger.info(`Processing page with ${response.data.data.length} records`);
        const enrichedData = response.data.data.map((item: any) => ({
          ...item,
          ad_creative_image_url: creativesMap[item.ad_id] || '',
        }));
        allData = allData.concat(enrichedData);
      }

      const nextUrl = response.data.paging?.next;
      if (nextUrl) {
        logger.debug('Fetching next insights page...');
        response = await this.apiClient.get(nextUrl);
      } else {
        break;
      }
    }

    return allData;
  }

  private async fetchAdCreatives(): Promise<Record<string, string>> {
    try {
      logger.info('Fetching ad creatives for images...');
      const url = `/${config.META_API_VERSION}/${config.META_AD_ACCOUNT_ID}/ads`;
      const params = {
        access_token: config.META_ACCESS_TOKEN,
        fields: 'id,adcreatives{image_url,thumbnail_url}',
        limit: 500
      };

      const response = await this.apiClient.get(url, { params });
      const map: Record<string, string> = {};

      response.data.data.forEach((ad: any) => {
        const creative = ad.adcreatives?.data?.[0];
        if (creative) {
          map[ad.id] = creative.image_url || creative.thumbnail_url || '';
        }
      });

      return map;
    } catch (error: any) {
      logger.error(`Error fetching ad creatives: ${error.message}`);
      return {};
    }
  }
}
