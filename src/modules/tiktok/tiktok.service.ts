import { createAxiosClient } from '../../core/utils/axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { TiktokTransformer } from './tiktok.transformer';
import { TiktokRepository } from './tiktok.repository';

export class TiktokService {
  private apiClient;

  constructor() {
    this.apiClient = createAxiosClient('https://business-api.tiktok.com/open_api/v1.3');
  }

  async syncMetrics(startDate: string, endDate: string): Promise<any> {
    try {
      logger.info(`Starting TikTok metrics sync from ${startDate} to ${endDate}`);
      
      const rawData = await this.fetchInsights(startDate, endDate);
      logger.info(`Fetched ${rawData.length} records from TikTok API`);

      const transformedData = TiktokTransformer.transform(rawData);
      
      if (transformedData.length > 0) {
        await TiktokRepository.saveMetrics(transformedData);
      } else {
        logger.info('No TikTok metrics found to save.');
      }

      return {
        success: true,
        message: `Processed ${transformedData.length} TikTok records`,
        count: transformedData.length,
      };
    } catch (error: any) {
      const message = error.response?.data?.message || error.message;
      logger.error(`Error syncing TikTok metrics: ${message}`);
      throw error;
    }
  }

  private async fetchInsights(startDate: string, endDate: string): Promise<any[]> {
    let allData: any[] = [];
    let page = 1;
    const pageSize = 100;

    const url = '/report/integrated/get/';

    while (true) {
      const params = {
        advertiser_id: config.TIKTOK_ADVERTISER_ID,
        report_type: 'BASIC',
        data_level: 'AUCTION_AD',
        dimensions: JSON.stringify(['stat_time_day', 'campaign_id', 'adgroup_id', 'ad_id']),
        metrics: JSON.stringify([
          'ad_id',
          'campaign_name',
          'adgroup_name',
          'ad_name',
          'spend',
          'impressions',
          'reach',
          'clicks',
          'conversion',
          'ctr',
          'image_url'
        ]),
        start_date: startDate,
        end_date: endDate,
        page: page,
        page_size: pageSize,
      };

      logger.debug(`Fetching TikTok insights page ${page}`);
      const response = await this.apiClient.get(url, { 
        params,
        headers: {
          'Access-Token': config.TIKTOK_ACCESS_TOKEN,
        }
      });

      if (response.data && response.data.code === 0 && response.data.data && response.data.data.list) {
        const list = response.data.data.list;
        allData = allData.concat(list);
        
        const totalPage = response.data.data.page_info.total_page;
        if (page >= totalPage) {
          break;
        }
        page++;
      } else {
        if (response.data && response.data.code !== 0) {
          throw new Error(`TikTok API Error: ${response.data.message} (Code: ${response.data.code})`);
        }
        break;
      }
    }

    return allData;
  }
}
