import { createAxiosClient } from '../../core/utils/axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { PostsTransformer } from './posts.transformer';
import { PostsRepository } from './posts.repository';

export class PostsService {
  private apiClient;

  constructor() {
    this.apiClient = createAxiosClient('https://graph.facebook.com/v25.0');
  }

  async syncPosts(): Promise<any> {
    try {
      logger.info('Starting posts synchronization...');
      const pages = await this.getPages();
      logger.info(`Found ${pages.length} pages to process.`);

      let totalProcessed = 0;
      const allTransformedMetrics: any[] = [];

      for (const page of pages) {
        logger.info(`Processing page: ${page.name} (${page.id})`);
        
        // 1. Process Facebook Posts
        const fbPosts = await this.getFacebookPosts(page.id, page.access_token);
        for (const post of fbPosts) {
          const insights = await this.getFacebookPostInsights(post.id, page.access_token);
          const normalized = PostsTransformer.normalizeFacebookPost(post, insights, page.name);
          allTransformedMetrics.push(normalized);
        }

        // 2. Process Instagram if connected
        const igId = await this.getInstagramId(page.id, page.access_token);
        if (igId) {
          logger.info(`Processing Instagram account: ${igId}`);
          const igMedia = await this.getInstagramMedia(igId, page.access_token);
          for (const media of igMedia) {
            const insights = await this.getInstagramInsights(media.id, page.access_token);
            const normalized = PostsTransformer.normalizeInstagramPost(media, insights, page.name);
            allTransformedMetrics.push(normalized);
          }
        }
        
        totalProcessed++;
      }

      if (allTransformedMetrics.length > 0) {
        await PostsRepository.saveMetricsBulk(allTransformedMetrics);
      }

      return {
        pages_processed: totalProcessed,
        posts_processed: allTransformedMetrics.length
      };
    } catch (error: any) {
      logger.error(`Error in PostsService.syncPosts: ${error.message}`);
      throw error;
    }
  }

  private async getPages(): Promise<any[]> {
    const response = await this.apiClient.get('/me/accounts', {
      params: { access_token: config.META_ACCESS_TOKEN }
    });
    return response.data.data || [];
  }

  private async getFacebookPosts(pageId: string, accessToken: string): Promise<any[]> {
    try {
      const response = await this.apiClient.get(`/${pageId}/posts`, {
        params: {
          access_token: accessToken,
          fields: 'id,message,created_time,permalink_url,full_picture,attachments',
          limit: 20
        }
      });
      return response.data.data || [];
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching posts for page ${pageId}: ${message}`);
      return []; // Devolver lista vacía para no romper el bucle
    }
  }

  private async getFacebookPostInsights(postId: string, accessToken: string): Promise<any[]> {
    try {
      const response = await this.apiClient.get(`/${postId}/insights`, {
        params: {
          access_token: accessToken,
          metric: 'post_impressions,post_impressions_unique,post_engaged_users,post_clicks'
        }
      });
      return response.data.data || [];
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching insights for FB post ${postId}: ${message}`);
      return [];
    }
  }

  private async getInstagramId(pageId: string, accessToken: string): Promise<string | null> {
    try {
      const response = await this.apiClient.get(`/${pageId}`, {
        params: {
          access_token: accessToken,
          fields: 'instagram_business_account'
        }
      });
      return response.data.instagram_business_account?.id || null;
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching Instagram ID for page ${pageId}: ${message}`);
      return null;
    }
  }

  private async getInstagramMedia(igId: string, accessToken: string): Promise<any[]> {
    try {
      const response = await this.apiClient.get(`/${igId}/media`, {
        params: {
          access_token: accessToken,
          fields: 'id,caption,media_url,permalink,timestamp,media_type',
          limit: 20
        }
      });
      return response.data.data || [];
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching IG media for account ${igId}: ${message}`);
      return [];
    }
  }

  private async getInstagramInsights(mediaId: string, accessToken: string): Promise<any[]> {
    try {
      const response = await this.apiClient.get(`/${mediaId}/insights`, {
        params: {
          access_token: accessToken,
          metric: 'impressions,reach,engagement,video_views'
        }
      });
      return response.data.data || [];
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching insights for IG media ${mediaId}: ${message}`);
      return [];
    }
  }
}
