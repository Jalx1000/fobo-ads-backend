import { createAxiosClient } from '../../core/utils/axios';
import { logger } from '../../core/utils/logger';
import { PostsTransformer } from './posts.transformer';
import { PostsRepository } from './posts.repository';
import { SocialAccountRepository } from '../accounts/accounts.repository';

// Post insights only available for posts < 28 days old (Meta API limitation)
const INSIGHTS_MAX_AGE_MS = 28 * 24 * 60 * 60 * 1000;

export class PostsService {
  private apiClient;

  constructor() {
    this.apiClient = createAxiosClient('https://graph.facebook.com/v25.0');
  }

  async syncPosts(startDate?: string, endDate?: string, client?: string): Promise<any> {
    logger.info(`Starting posts sync — client: ${client ?? 'all'} | range: ${startDate ?? 'all'} → ${endDate ?? 'all'}`);

    let fbAccounts = await SocialAccountRepository.findAll({ network: 'facebook' });

    // Filter by client name when specified
    if (client) {
      fbAccounts = fbAccounts.filter(a =>
        (a.display_name || '').toLowerCase() === client.toLowerCase()
      );
    }

    logger.info(`Found ${fbAccounts.length} Facebook pages to sync${client ? ` for client "${client}"` : ''}`);

    if (!fbAccounts.length) {
      logger.warn('No Facebook pages found. Connect pages via /cuentas first.');
      return { pages_processed: 0, posts_processed: 0 };
    }

    let totalProcessed = 0;
    const allPosts: any[] = [];
    const syncedIgIds = new Set<string>(); // Tarea C: evitar duplicados de IG

    // ── FACEBOOK + IG vinculado ────────────────────────────────────────
    for (const account of fbAccounts) {
      const token = (account as any).access_token;
      if (!token) {
        logger.warn(`Skipping ${account.display_name}: no access_token stored`);
        continue;
      }

      logger.info(`Processing page: ${account.display_name} (${account.external_id})`);

      // Facebook posts
      const fbPosts = await this.getFacebookPosts(account.external_id, token, startDate, endDate);
      logger.info(`Page ${account.display_name}: ${fbPosts.length} FB posts`);

      for (const post of fbPosts) {
        // Tarea A: solo llamar insights para posts recientes (< 28 días)
        const postAge = Date.now() - new Date(post.created_time).getTime();
        const insights = postAge <= INSIGHTS_MAX_AGE_MS
          ? await this.getFacebookPostInsights(post.id, token)
          : [];

        allPosts.push(
          PostsTransformer.normalizeFacebookPost(post, insights, account.display_name || account.external_id)
        );
      }

      // Instagram vinculado a esta página
      const igId = await this.getInstagramId(account.external_id, token);
      if (igId) {
        syncedIgIds.add(igId);
        logger.info(`Processing IG ${igId} for ${account.display_name}`);
        const igMedia = await this.getInstagramMedia(igId, token, startDate, endDate);
        logger.info(`IG ${igId}: ${igMedia.length} media`);

        for (const media of igMedia) {
          // Tarea B: métricas correctas por tipo de media
          const insights = await this.getInstagramInsights(media.id, token, media.media_type);
          allPosts.push(
            PostsTransformer.normalizeInstagramPost(media, insights, account.display_name || account.external_id)
          );
        }
      }

      totalProcessed++;
      await new Promise(r => setTimeout(r, 150));
    }

    // ── TAREA C: Instagram accounts de SocialAccount no procesados aún ─
    let igAccounts = await SocialAccountRepository.findAll({ network: 'instagram' });
    if (client) {
      igAccounts = igAccounts.filter(a =>
        (a.display_name || '').toLowerCase().includes(client.toLowerCase()) ||
        (a.username || '').toLowerCase().includes(client.toLowerCase())
      );
    }
    for (const igAccount of igAccounts) {
      if (syncedIgIds.has(igAccount.external_id)) continue; // ya procesado via FB page

      if (!igAccount.parent_account_id) {
        logger.warn(`IG account ${igAccount.display_name}: no parent_account_id, skipping`);
        continue;
      }

      const parentFB = await SocialAccountRepository.findById(igAccount.parent_account_id);
      const token = parentFB ? (parentFB as any).access_token : null;
      if (!token) {
        logger.warn(`IG account ${igAccount.display_name}: parent FB token not found`);
        continue;
      }

      logger.info(`Processing standalone IG: ${igAccount.display_name} (${igAccount.external_id})`);
      const igMedia = await this.getInstagramMedia(igAccount.external_id, token, startDate, endDate);
      logger.info(`IG ${igAccount.display_name}: ${igMedia.length} media`);

      for (const media of igMedia) {
        const insights = await this.getInstagramInsights(media.id, token, media.media_type);
        allPosts.push(
          PostsTransformer.normalizeInstagramPost(media, insights, igAccount.display_name || igAccount.external_id)
        );
      }

      syncedIgIds.add(igAccount.external_id);
    }

    if (allPosts.length > 0) {
      await PostsRepository.saveMetricsBulk(allPosts);
    }

    logger.info(`Posts sync done: ${totalProcessed} FB pages, ${syncedIgIds.size} IG accounts, ${allPosts.length} total posts`);
    return { pages_processed: totalProcessed, ig_accounts_processed: syncedIgIds.size, posts_processed: allPosts.length };
  }

  // ── FACEBOOK ──────────────────────────────────────────────────────────

  private async getFacebookPosts(pageId: string, token: string, since?: string, until?: string): Promise<any[]> {
    try {
      const params: any = {
        access_token: token,
        fields: 'id,message,created_time,permalink_url,full_picture,attachments,reactions.summary(true),comments.summary(true),shares',
        limit: 100,
      };
      if (since) params.since = since;
      if (until) params.until = until;

      const res = await this.apiClient.get(`/${pageId}/posts`, { params });
      return res.data.data || [];
    } catch (error: any) {
      const code = error.response?.data?.error?.code;
      const message = error.response?.data?.error?.message || error.message;

      // Tarea D: detectar error de permisos e indicar reconexión
      if (code === 10 || code === 200 || code === 190) {
        logger.warn(`[RECONNECT_REQUIRED] Page ${pageId}: ${message}. Reconnect via /cuentas to grant pages_read_engagement.`);
      } else {
        logger.error(`Error fetching posts for page ${pageId}: ${message}`);
      }
      return [];
    }
  }

  // Tarea A: solo se llama para posts < 28 días — solo busca impressions/reach
  private async getFacebookPostInsights(postId: string, token: string): Promise<any[]> {
    try {
      const res = await this.apiClient.get(`/${postId}/insights`, {
        params: {
          access_token: token,
          metric: 'post_impressions,post_impressions_unique,post_engaged_users,post_clicks',
        },
      });
      return res.data.data || [];
    } catch (error: any) {
      const code = error.response?.data?.error?.code;
      if (code === 10 || code === 200) {
        logger.warn(`[RECONNECT_REQUIRED] Post insights ${postId}: missing read_insights permission`);
      }
      // No loggear error para posts sin insights (normal para orgánicos)
      return [];
    }
  }

  // ── INSTAGRAM ─────────────────────────────────────────────────────────

  private async getInstagramId(pageId: string, token: string): Promise<string | null> {
    try {
      const res = await this.apiClient.get(`/${pageId}`, {
        params: { access_token: token, fields: 'instagram_business_account' },
      });
      return res.data.instagram_business_account?.id || null;
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching IG ID for page ${pageId}: ${message}`);
      return null;
    }
  }

  private async getInstagramMedia(igId: string, token: string, since?: string, until?: string): Promise<any[]> {
    try {
      const params: any = {
        access_token: token,
        fields: 'id,caption,media_url,permalink,timestamp,media_type,like_count,comments_count',
        limit: 100,
      };
      if (since) params.since = since;
      if (until) params.until = until;

      const res = await this.apiClient.get(`/${igId}/media`, { params });
      return res.data.data || [];
    } catch (error: any) {
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`Error fetching IG media for ${igId}: ${message}`);
      return [];
    }
  }

  // Tarea B: métricas correctas según tipo de media
  private async getInstagramInsights(mediaId: string, token: string, mediaType?: string): Promise<any[]> {
    try {
      const type = (mediaType || '').toUpperCase();
      let metric: string;

      if (type === 'VIDEO' || type === 'REELS') {
        metric = 'impressions,reach,saved,plays';
      } else if (type === 'STORY') {
        metric = 'impressions,reach';
      } else {
        // IMAGE, CAROUSEL_ALBUM, default
        metric = 'impressions,reach,saved';
      }

      const res = await this.apiClient.get(`/${mediaId}/insights`, {
        params: { access_token: token, metric },
      });
      return res.data.data || [];
    } catch (error: any) {
      // Insights de IG pueden fallar para media viejo (> 2 años) o cuentas sin Business/Creator
      const code = error.response?.data?.error?.code;
      if (code === 10 || code === 200) {
        logger.warn(`[RECONNECT_REQUIRED] IG media insights ${mediaId}: missing permission`);
      }
      return [];
    }
  }
}
