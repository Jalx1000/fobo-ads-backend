import { createAxiosClient } from '../../core/utils/axios';
import { logger } from '../../core/utils/logger';
import { PostsTransformer } from './posts.transformer';
import { PostsRepository } from './posts.repository';
import { MetaAccountRepository } from '../meta/meta.account.repository';
import { InstagramAccountRepository } from '../meta/instagram-account.repository';

// Post insights only available for posts < 28 days old (Meta API limitation)
const INSIGHTS_MAX_AGE_MS = 28 * 24 * 60 * 60 * 1000;

export class PostsService {
  private apiClient;

  constructor() {
    this.apiClient = createAxiosClient('https://graph.facebook.com/v25.0', 30000);
  }

  async syncPosts(startDate?: string, endDate?: string, client?: string): Promise<any> {
    logger.info(`Starting posts sync — client: ${client ?? 'all'} | range: ${startDate ?? 'all'} → ${endDate ?? 'all'}`);

    let fbAccounts = await MetaAccountRepository.listAll();
    // Excluir registros sintéticos de solo ad account (page_id = act_xxx)
    fbAccounts = fbAccounts.filter((a: any) => !String(a.page_id || '').startsWith('act_'));

    // Filter by client name when specified
    if (client) {
      fbAccounts = fbAccounts.filter(a =>
        (a.page_name || '').toLowerCase() === client.toLowerCase()
      );
    }

    logger.info(`Found ${fbAccounts.length} Facebook pages to sync${client ? ` for client "${client}"` : ''}`);

    if (!fbAccounts.length) {
      logger.warn('No Facebook pages found. Will still try Instagram accounts from instagram_accounts.');
    }

    let totalProcessed = 0;
    const allPosts: any[] = [];
    const syncedIgIds = new Set<string>();

    // ── FACEBOOK + IG vinculado ────────────────────────────────────────
    for (const account of fbAccounts) {
      const token = (account as any).page_token;
      if (!token) {
        logger.warn(`Skipping ${account.page_name}: no page_token stored`);
        continue;
      }

      logger.info(`Processing page: ${account.page_name} (${account.page_id})`);

      // Facebook posts
      const fbPosts = await this.getFacebookPosts(account.page_id, token, startDate, endDate);
      logger.info(`Page ${account.page_name}: ${fbPosts.length} FB posts`);

      for (const post of fbPosts) {
        // Tarea A: solo llamar insights para posts recientes (< 28 días)
        const postAge = Date.now() - new Date(post.created_time).getTime();
        const insights = postAge <= INSIGHTS_MAX_AGE_MS
          ? await this.getFacebookPostInsights(post.id, token)
          : [];

        allPosts.push(
          PostsTransformer.normalizeFacebookPost(post, insights, account.page_name || account.page_id)
        );
      }

      totalProcessed++;
      await new Promise(r => setTimeout(r, 150));
    }

    const igAccounts = await this.getInstagramAccountsForSync(client);
    for (const account of igAccounts) {
      if (!account.ig_user_id || syncedIgIds.has(account.ig_user_id)) continue;
      if (!account.access_token) {
        logger.warn(`Skipping IG ${account.ig_user_id}: no access_token stored`);
        continue;
      }

      syncedIgIds.add(account.ig_user_id);
      const clientName = account.page_name || account.brand_name || account.display_name || account.username || account.ig_user_id;
      logger.info(`Processing IG ${account.ig_user_id} for ${clientName}`);
      const igMedia = await this.getInstagramMedia(account.ig_user_id, account.access_token, startDate, endDate);
      logger.info(`IG ${account.ig_user_id}: ${igMedia.length} media`);

      for (const media of igMedia) {
        const insights = await this.getInstagramInsights(media.id, account.access_token, media.media_type);
        allPosts.push(
          PostsTransformer.normalizeInstagramPost(media, insights, clientName)
        );
      }

      await InstagramAccountRepository.updateLastSynced(account.id);
      await new Promise(r => setTimeout(r, 150));
    }

    if (allPosts.length > 0) {
      await PostsRepository.saveMetricsBulk(allPosts);
    }

    logger.info(`Posts sync done: ${totalProcessed} FB pages, ${syncedIgIds.size} IG accounts, ${allPosts.length} total posts`);
    return { pages_processed: totalProcessed, ig_accounts_processed: syncedIgIds.size, posts_processed: allPosts.length };
  }

  async getClients(): Promise<string[]> {
    const [pages, instagram] = await Promise.all([
      MetaAccountRepository.listAll(),
      InstagramAccountRepository.findAll(),
    ]);
    const clients = new Set<string>();
    for (const page of pages as any[]) {
      if (!String(page.page_id || '').startsWith('act_') && page.page_name) {
        clients.add(page.page_name);
      }
    }
    for (const account of instagram as any[]) {
      const name = account.page_name || account.brand_name || account.display_name || account.username;
      if (name) clients.add(name);
    }
    return [...clients].sort((a, b) => a.localeCompare(b));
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

      let allPosts: any[] = [];
      let res = await this.apiClient.get(`/${pageId}/posts`, { params });
      allPosts = allPosts.concat(res.data.data || []);

      // Paginate through all results
      while (res.data?.paging?.next) {
        res = await this.apiClient.get(res.data.paging.next);
        allPosts = allPosts.concat(res.data.data || []);
        await new Promise(r => setTimeout(r, 200));
      }

      return allPosts;
    } catch (error: any) {
      const code = error.response?.data?.error?.code;
      const message = error.response?.data?.error?.message || error.message;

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

  private async getInstagramAccountsForSync(client?: string) {
    const rows = await InstagramAccountRepository.findAll();
    if (!client) return rows;
    const needle = client.toLowerCase();
    return rows.filter((account: any) =>
      [account.page_name, account.brand_name, account.display_name, account.username, account.ig_user_id]
        .filter(Boolean)
        .some((value: string) => value.toLowerCase() === needle)
    );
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

      let allMedia: any[] = [];
      let res = await this.apiClient.get(`/${igId}/media`, { params });
      allMedia = allMedia.concat(res.data.data || []);

      // Paginate through all results
      while (res.data?.paging?.next) {
        res = await this.apiClient.get(res.data.paging.next);
        allMedia = allMedia.concat(res.data.data || []);
        await new Promise(r => setTimeout(r, 200));
      }

      return allMedia;
    } catch (error: any) {
      const code = error.response?.data?.error?.code;
      const message = error.response?.data?.error?.message || error.message;
      if (code === 10 || code === 200) {
        logger.warn(`[RECONNECT_REQUIRED] IG media ${igId}: ${message}`);
      } else {
        logger.error(`Error fetching IG media for ${igId}: ${message}`);
      }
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
