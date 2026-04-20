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
      
      const rawData = await this.fetchInsights(startDate, endDate);
      logger.info(`Fetched ${rawData.length} records from Meta API`);

      const transformedData = MetricsTransformer.transform(rawData);
      
      if (transformedData.length > 0) {
        await MetaRepository.saveMetrics(transformedData);
      } else {
        logger.info('No metrics found to save.');
      }

      // Sincronizar métricas orgánicas si están configuradas
      if (config.META_PAGE_ID) {
        await this.syncPageMetrics(endDate);
      }
      if (config.META_INSTAGRAM_BUSINESS_ID) {
        await this.syncInstagramMetrics(endDate);
      }

      return {
        success: true,
        message: `Processed ${transformedData.length} records and organic metrics`,
        count: transformedData.length,
      };
    } catch (error) {
      logger.error('Error syncing Meta metrics', error);
      throw error;
    }
  }

  private async syncPageMetrics(date: string) {
    try {
      logger.info(`Fetching organic metrics for Facebook Page: ${config.META_PAGE_ID}`);
      
      // Obtener total de fans
      const pageRes = await this.apiClient.get(`/${config.META_PAGE_ID}`, {
        params: { access_token: config.META_ACCESS_TOKEN, fields: 'fan_count' }
      });
      const followersCount = pageRes.data.fan_count || 0;

      // Obtener nuevos fans del día
      const insightsRes = await this.apiClient.get(`/${config.META_PAGE_ID}/insights`, {
        params: {
          access_token: config.META_ACCESS_TOKEN,
          metric: 'page_fan_adds_unique',
          period: 'day',
          until: date
        }
      });
      
      const newFollowers = insightsRes.data.data?.[0]?.values?.[0]?.value || 0;

      await MetaRepository.saveOrganicMetrics({
        source: 'facebook',
        client: 'PowerPlate',
        date,
        followers_count: followersCount,
        new_followers: newFollowers
      });
    } catch (error) {
      logger.error('Error syncing FB Page metrics', error);
    }
  }

  private async syncInstagramMetrics(date: string) {
    try {
      logger.info(`Fetching organic metrics for Instagram: ${config.META_INSTAGRAM_BUSINESS_ID}`);
      
      // Obtener total de seguidores
      const igRes = await this.apiClient.get(`/${config.META_INSTAGRAM_BUSINESS_ID}`, {
        params: { access_token: config.META_ACCESS_TOKEN, fields: 'followers_count' }
      });
      const followersCount = igRes.data.followers_count || 0;

      // Obtener nuevos seguidores del día
      const insightsRes = await this.apiClient.get(`/${config.META_INSTAGRAM_BUSINESS_ID}/insights`, {
        params: {
          access_token: config.META_ACCESS_TOKEN,
          metric: 'follower_count',
          period: 'day',
          until: date
        }
      });
      
      const newFollowers = insightsRes.data.data?.[0]?.values?.[0]?.value || 0;

      await MetaRepository.saveOrganicMetrics({
        source: 'instagram',
        client: 'PowerPlate',
        date,
        followers_count: followersCount,
        new_followers: newFollowers
      });
    } catch (error) {
      logger.error('Error syncing Instagram metrics', error);
    }
  }

  private async fetchInsights(startDate: string, endDate: string): Promise<any[]> {
    let allData: any[] = [];
    let url = `/${config.META_API_VERSION}/${config.META_AD_ACCOUNT_ID}/insights`;

    const params = {
      access_token: config.META_ACCESS_TOKEN,
      fields: 'ad_id,ad_name,adset_name,campaign_name,impressions,reach,clicks,ctr,spend,actions,ad_creative{image_url,thumbnail_url}',
      action_breakdowns: 'action_type',
      breakdowns: 'publisher_platform', // Add breakdown by platform (facebook, instagram, etc.)
      time_range: JSON.stringify({ since: startDate, until: endDate }),
      level: 'ad',
    };

    logger.debug(`Fetching initial insights page for ${config.META_AD_ACCOUNT_ID}`);
    let response = await this.apiClient.get(url, { params });

    while (true) {
      if (response.data && response.data.data) {
        logger.info(`Processing page with ${response.data.data.length} records`);
        const enrichedData = response.data.data.map((item: any) => ({
          ...item,
          ad_creative_image_url: item.ad_creative?.image_url || item.ad_creative?.thumbnail_url || '',
        }));
        allData = allData.concat(enrichedData);
      }

      // Manejar la paginación usando 'next' url provista por la API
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
}
