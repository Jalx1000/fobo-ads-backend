import { createAxiosClient } from '../../core/utils/axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetaTransformer } from './meta.transformer';
import { MetaRepository } from './meta.repository';
import { MetaAccountRepository } from './meta.account.repository';
import { MetaAuthService } from './meta.auth.service';

export class MetaService {
  private apiClient;
  private authService = new MetaAuthService();

  constructor() {
    this.apiClient = createAxiosClient(`https://graph.facebook.com/${config.META_API_VERSION}`);
  }

  // ─────────────────────────────────────────────
  // SYNC POR MARCA (nuevo — multi-tenant)
  // ─────────────────────────────────────────────

  async syncBrandData(brandId: string, startDate: string, endDate: string): Promise<any> {
    const accounts = await MetaAccountRepository.findByBrand(brandId);

    if (!accounts.length) {
      throw new Error(`La marca ${brandId} no tiene cuentas Meta conectadas. Conecta una cuenta primero.`);
    }

    logger.info(`🚀 Sync Meta para brand ${brandId}: ${accounts.length} cuenta(s) — ${startDate} → ${endDate}`);

    let totalAdsSaved = 0;
    let totalPostsSaved = 0;

    for (const account of accounts) {
      const token = await this.authService.getValidPageToken(account.page_id);

      // Ads
      if (account.ad_account_id) {
        try {
          const adsData = await this.fetchAdInsights(account.ad_account_id, token, startDate, endDate);
          if (adsData.length > 0) {
            const transformed = MetaTransformer.transformAds(adsData, account.page_name || brandId);
            await MetaRepository.saveMetrics(transformed);
            totalAdsSaved += transformed.length;
          }
        } catch (e: any) {
          logger.error(`Ads sync falló para ${account.page_name} (${account.ad_account_id}): ${e.message}`);
        }
      }

      // Facebook Page: seguidores + posts
      try {
        await this.syncOrganicFollowerRange(account.page_id, token, account.page_name || brandId, startDate, endDate);

        const fbPosts = await this.fetchFacebookPosts(account.page_id, token, startDate, endDate);
        if (fbPosts.length > 0) {
          const normalized: any[] = [];
          for (let i = 0; i < fbPosts.length; i += 50) {
            const chunk = fbPosts.slice(i, i + 50);
            const insightsMap = await this.fetchBulkPostInsights(chunk.map(p => p.id), token);
            chunk.forEach(p => normalized.push(
              MetaTransformer.normalizeFacebookPost(p, insightsMap[p.id] || [], account.page_name || brandId)
            ));
          }
          await MetaRepository.savePosts(normalized);
          totalPostsSaved += normalized.length;
        }
      } catch (e: any) {
        logger.error(`FB page sync falló para ${account.page_name}: ${e.message}`);
      }

      // Instagram
      if (account.ig_account_id) {
        try {
          await this.syncInstagramFollowerRange(account.ig_account_id, token, account.page_name || brandId, startDate, endDate);

          const igMedia = await this.fetchInstagramMedia(account.ig_account_id, token, startDate, endDate);
          if (igMedia.length > 0) {
            const normalized: any[] = [];
            for (let i = 0; i < igMedia.length; i += 50) {
              const chunk = igMedia.slice(i, i + 50);
              const insightsMap = await this.fetchBulkInstagramInsights(chunk.map(m => m.id), token);
              chunk.forEach(m => normalized.push(
                MetaTransformer.normalizeInstagramPost(m, insightsMap[m.id] || [], account.page_name || brandId)
              ));
            }
            await MetaRepository.savePosts(normalized);
            totalPostsSaved += normalized.length;
          }
        } catch (e: any) {
          logger.error(`IG sync falló para ${account.page_name}: ${e.message}`);
        }
      }

      await MetaAccountRepository.updateLastSynced(account.id);
      await new Promise(r => setTimeout(r, 200));
    }

    return {
      success: true,
      brandId,
      summary: { accounts: accounts.length, ads_records: totalAdsSaved, posts: totalPostsSaved },
    };
  }

  // ─────────────────────────────────────────────
  // SYNC GLOBAL VÍA BM (legacy — mantener mientras se migra)
  // ─────────────────────────────────────────────

  async syncBusinessData(startDate: string, endDate: string): Promise<any> {
    const businessId = config.META_BUSINESS_MANAGER_ID;
    const systemToken = config.META_ACCESS_TOKEN;

    if (!businessId) throw new Error('META_BUSINESS_MANAGER_ID no configurado');

    logger.info(`🚀 Sync Meta BM global: ${businessId} — ${startDate} → ${endDate}`);

    const adAccounts = await this.getAdAccountsFromBM(systemToken, businessId);
    let totalAdsSaved = 0;

    for (const account of adAccounts) {
      try {
        const adsData = await this.fetchAdInsights(account.id, systemToken, startDate, endDate);
        if (adsData.length > 0) {
          const transformed = MetaTransformer.transformAds(adsData, account.name);
          await MetaRepository.saveMetrics(transformed);
          totalAdsSaved += transformed.length;
        }
        await new Promise(r => setTimeout(r, 100));
      } catch (e: any) {
        logger.error(`Ad account ${account.name} (${account.id}): ${e.message}`);
      }
    }

    const pages = await this.getPagesFromBM(systemToken, businessId);
    let totalPostsSaved = 0;

    for (const page of pages) {
      try {
        await this.syncOrganicFollowerRange(page.id, page.access_token, page.name, startDate, endDate);

        const fbPosts = await this.fetchFacebookPosts(page.id, page.access_token, startDate, endDate);
        if (fbPosts.length > 0) {
          const normalized: any[] = [];
          for (let i = 0; i < fbPosts.length; i += 50) {
            const chunk = fbPosts.slice(i, i + 50);
            const insightsMap = await this.fetchBulkPostInsights(chunk.map(p => p.id), page.access_token);
            chunk.forEach(p => normalized.push(
              MetaTransformer.normalizeFacebookPost(p, insightsMap[p.id] || [], page.name)
            ));
          }
          await MetaRepository.savePosts(normalized);
          totalPostsSaved += normalized.length;
        }

        const igId = await this.getInstagramAccountId(page.id, page.access_token);
        if (igId) {
          await this.syncInstagramFollowerRange(igId, page.access_token, page.name, startDate, endDate);

          const igMedia = await this.fetchInstagramMedia(igId, page.access_token, startDate, endDate);
          if (igMedia.length > 0) {
            const normalized: any[] = [];
            for (let i = 0; i < igMedia.length; i += 50) {
              const chunk = igMedia.slice(i, i + 50);
              const insightsMap = await this.fetchBulkInstagramInsights(chunk.map(m => m.id), page.access_token);
              chunk.forEach(m => normalized.push(
                MetaTransformer.normalizeInstagramPost(m, insightsMap[m.id] || [], page.name)
              ));
            }
            await MetaRepository.savePosts(normalized);
            totalPostsSaved += normalized.length;
          }
        }
        await new Promise(r => setTimeout(r, 200));
      } catch (e: any) {
        logger.error(`Página ${page.name} (${page.id}): ${e.message}`);
      }
    }

    return {
      success: true,
      summary: { ad_accounts: adAccounts.length, ads_records: totalAdsSaved, pages: pages.length, organic_posts: totalPostsSaved },
    };
  }

  // ─────────────────────────────────────────────
  // MÉTODOS PRIVADOS — API CALLS
  // ─────────────────────────────────────────────

  private async getAdAccountsFromBM(token: string, businessId: string): Promise<any[]> {
    const params = { access_token: token, fields: 'id,account_id,name' };
    const [owned, client] = await Promise.all([
      this.apiClient.get(`/${businessId}/owned_ad_accounts`, { params }),
      this.apiClient.get(`/${businessId}/client_ad_accounts`, { params }),
    ]);
    return [...(owned.data.data || []), ...(client.data.data || [])];
  }

  private async getPagesFromBM(token: string, businessId: string): Promise<any[]> {
    const params = { access_token: token, fields: 'id,name,access_token' };
    const [owned, client] = await Promise.all([
      this.apiClient.get(`/${businessId}/owned_pages`, { params }),
      this.apiClient.get(`/${businessId}/client_pages`, { params }),
    ]);
    return [...(owned.data.data || []), ...(client.data.data || [])];
  }

  private async fetchAdInsights(accountId: string, token: string, start: string, end: string): Promise<any[]> {
    let allData: any[] = [];
    const params: any = {
      access_token: token,
      level: 'ad',
      time_range: JSON.stringify({ since: start, until: end }),
      fields: [
        'ad_id', 'ad_name', 'adset_name', 'campaign_name', 'objective',
        'impressions', 'reach', 'clicks', 'ctr', 'cpm', 'spend',
        'frequency', 'actions',
        'video_play_actions', 'video_p25_watched_actions',
        'video_p50_watched_actions', 'video_p75_watched_actions',
        'video_p100_watched_actions',
      ].join(','),
      breakdowns: 'publisher_platform',
      limit: 100,
    };

    let response = await this.apiClient.get(`/${accountId}/insights`, { params });
    while (response.data?.data) {
      allData = allData.concat(response.data.data);
      if (response.data.paging?.next) {
        response = await this.apiClient.get(response.data.paging.next);
      } else break;
    }
    return allData;
  }

  private async fetchFacebookPosts(pageId: string, token: string, start: string, end: string): Promise<any[]> {
    const res = await this.apiClient.get(`/${pageId}/posts`, {
      params: {
        access_token: token,
        fields: 'id,message,created_time,full_picture,permalink_url',
        since: start,
        until: end,
        limit: 100,
      },
    });
    return res.data.data || [];
  }

  private async fetchBulkPostInsights(postIds: string[], token: string): Promise<Record<string, any[]>> {
    try {
      const res = await this.apiClient.get('/', {
        params: {
          access_token: token,
          ids: postIds.join(','),
          fields: 'insights{name,values}',
        },
      });
      const map: Record<string, any[]> = {};
      Object.keys(res.data).forEach(id => {
        map[id] = res.data[id].insights?.data || [];
      });
      return map;
    } catch (e: any) {
      logger.error(`fetchBulkPostInsights: ${e.message}`);
      return {};
    }
  }

  private async fetchBulkInstagramInsights(mediaIds: string[], token: string): Promise<Record<string, any[]>> {
    try {
      const res = await this.apiClient.get('/', {
        params: {
          access_token: token,
          ids: mediaIds.join(','),
          fields: 'insights.metric(impressions,reach,engagement,video_views,saved,shares,plays,profile_visits)',
        },
      });
      const map: Record<string, any[]> = {};
      Object.keys(res.data).forEach(id => {
        map[id] = res.data[id].insights?.data || [];
      });
      return map;
    } catch (e: any) {
      logger.error(`fetchBulkInstagramInsights: ${e.message}`);
      return {};
    }
  }

  /**
   * Sincroniza seguidores día a día para todo el rango.
   * Reemplaza syncOrganicFollowers que solo guardaba 1 día (endDate).
   */
  private async syncOrganicFollowerRange(
    pageId: string, token: string, clientName: string, start: string, end: string
  ) {
    try {
      const [pageRes, insightsRes] = await Promise.all([
        this.apiClient.get(`/${pageId}`, {
          params: { access_token: token, fields: 'fan_count' },
        }),
        this.apiClient.get(`/${pageId}/insights`, {
          params: {
            access_token: token,
            metric: 'page_fan_adds_unique',
            period: 'day',
            time_range: JSON.stringify({ since: start, until: end }),
          },
        }),
      ]);

      const fanCount = pageRes.data.fan_count || 0;
      const dailyValues: any[] = insightsRes.data.data?.[0]?.values || [];

      for (const { value, end_time } of dailyValues) {
        const date = end_time.substring(0, 10); // 'YYYY-MM-DD'
        await MetaRepository.saveOrganicMetrics({
          source: 'facebook',
          client: clientName,
          date,
          followers_count: fanCount,
          new_followers: Number(value) || 0,
        });
      }
    } catch (e: any) {
      logger.error(`syncOrganicFollowerRange FB ${clientName}: ${e.message}`);
    }
  }

  private async syncInstagramFollowerRange(
    igId: string, token: string, clientName: string, start: string, end: string
  ) {
    try {
      const [igRes, insightsRes] = await Promise.all([
        this.apiClient.get(`/${igId}`, {
          params: { access_token: token, fields: 'followers_count' },
        }),
        this.apiClient.get(`/${igId}/insights`, {
          params: {
            access_token: token,
            metric: 'follower_count',
            period: 'day',
            time_range: JSON.stringify({ since: start, until: end }),
          },
        }),
      ]);

      const followersCount = igRes.data.followers_count || 0;
      const dailyValues: any[] = insightsRes.data.data?.[0]?.values || [];

      for (const { value, end_time } of dailyValues) {
        const date = end_time.substring(0, 10);
        await MetaRepository.saveOrganicMetrics({
          source: 'instagram',
          client: clientName,
          date,
          followers_count: followersCount,
          new_followers: Number(value) || 0,
        });
      }
    } catch (e: any) {
      logger.error(`syncInstagramFollowerRange ${clientName}: ${e.message}`);
    }
  }

  private async getInstagramAccountId(pageId: string, token: string): Promise<string | null> {
    const res = await this.apiClient.get(`/${pageId}`, {
      params: { access_token: token, fields: 'instagram_business_account' },
    });
    return res.data.instagram_business_account?.id || null;
  }

  private async fetchInstagramMedia(igId: string, token: string, start: string, end: string): Promise<any[]> {
    const res = await this.apiClient.get(`/${igId}/media`, {
      params: {
        access_token: token,
        fields: 'id,caption,media_type,media_url,permalink,timestamp',
        since: start,
        until: end,
        limit: 100,
      },
    });
    return res.data.data || [];
  }
}
