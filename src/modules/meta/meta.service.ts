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

      return {
        success: true,
        message: `Processed ${transformedData.length} records`,
        count: transformedData.length,
      };
    } catch (error) {
      logger.error('Error syncing Meta metrics', error);
      throw error;
    }
  }

  private async fetchInsights(startDate: string, endDate: string): Promise<any[]> {
    let allData: any[] = [];
    let url = `/${config.META_API_VERSION}/${config.META_AD_ACCOUNT_ID}/insights`;

    const params = {
      access_token: config.META_ACCESS_TOKEN,
      fields: 'campaign_name,adset_name,ad_name,impressions,reach,clicks,ctr,spend,actions',
      action_breakdowns: 'action_type',
      time_range: JSON.stringify({ since: startDate, until: endDate }),
      level: 'ad',
    };

    logger.debug(`Fetching initial insights page for ${config.META_AD_ACCOUNT_ID}`);
    let response = await this.apiClient.get(url, { params });

    while (true) {
      if (response.data && response.data.data) {
        allData = allData.concat(response.data.data);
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
