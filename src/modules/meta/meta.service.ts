import { createAxiosClient } from '../../core/utils/axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetaTransformer } from './meta.transformer';
import { MetaRepository } from './meta.repository';

export class MetaService {
  private apiClient;
  private readonly businessId = config.META_BUSINESS_MANAGER_ID;
  private readonly systemToken = config.META_ACCESS_TOKEN;

  constructor() {
    this.apiClient = createAxiosClient('https://graph.facebook.com/v25.0');
  }

  /**
   * Flujo ETL Principal para el Business Manager
   */
  async syncBusinessData(startDate: string, endDate: string): Promise<any> {
    try {
      if (!this.businessId) throw new Error('META_BUSINESS_MANAGER_ID no configurado');

      logger.info(`🚀 Iniciando sincronización Meta Business: ${this.businessId}`);

      // 1. Obtener Cuentas Publicitarias
      const adAccounts = await this.getAdAccounts();
      logger.info(`📊 Procesando ${adAccounts.length} cuentas publicitarias`);

      let totalAdsSaved = 0;
      for (const account of adAccounts) {
        try {
          const adsData = await this.fetchAdInsights(account.id, startDate, endDate);
          if (adsData.length > 0) {
            const transformedAds = MetaTransformer.transformAds(adsData, account.name);
            await MetaRepository.saveMetrics(transformedAds);
            totalAdsSaved += transformedAds.length;
          }
          // Pequeña pausa para evitar saturar memoria/conexiones
          await new Promise(resolve => setTimeout(resolve, 100));
        } catch (e: any) {
          logger.error(`⚠️ Error al sincronizar cuenta publicitaria ${account.name} (${account.id}): ${e.message}`);
        }
      }

      // 2. Obtener Páginas de Facebook
      const pages = await this.getPages();
      logger.info(`📄 Procesando ${pages.length} páginas de Facebook`);

      let totalPostsSaved = 0;
      for (const page of pages) {
        try {
          logger.info(`📄 Procesando página: ${page.name} (${page.id})`);

          // 2.1 MÉTRICAS ORGÁNICAS (Seguidores/Fans)
          await this.syncOrganicFollowers(page.id, page.name, page.access_token, endDate);

          // 2.2 Posts de Facebook e Insights reales (FILTRADO POR FECHA)
          const fbPosts = await this.fetchFacebookPosts(page.id, page.access_token, startDate, endDate);
          if (fbPosts.length > 0) {
            logger.info(`📸 Obteniendo insights para ${fbPosts.length} posts de FB en ${page.name}...`);
            const normalizedFb: any[] = [];
            
            // Procesar en lotes de 50 para insights
            for (let i = 0; i < fbPosts.length; i += 50) {
              const chunk = fbPosts.slice(i, i + 50);
              const postIds = chunk.map(p => p.id);
              const insightsMap = await this.fetchBulkPostInsights(postIds, page.access_token);
              
              chunk.forEach(p => {
                normalizedFb.push(MetaTransformer.normalizeFacebookPost(p, insightsMap[p.id] || [], page.name));
              });
            }
            await MetaRepository.savePosts(normalizedFb);
            totalPostsSaved += normalizedFb.length;
          }

          // 2.3 Cuenta de Instagram vinculada
          const igId = await this.getInstagramAccountId(page.id, page.access_token);
          if (igId) {
            await this.syncInstagramFollowers(igId, page.name, page.access_token, endDate);

            const igMedia = await this.fetchInstagramMedia(igId, page.access_token, startDate, endDate);
            if (igMedia.length > 0) {
              logger.info(`📸 Obteniendo insights para ${igMedia.length} media de IG en ${page.name}...`);
              const normalizedIg: any[] = [];
              
              for (let i = 0; i < igMedia.length; i += 50) {
                const chunk = igMedia.slice(i, i + 50);
                const mediaIds = chunk.map(m => m.id);
                const insightsMap = await this.fetchBulkInstagramInsights(mediaIds, page.access_token);

                chunk.forEach(media => {
                  normalizedIg.push(MetaTransformer.normalizeInstagramPost(media, insightsMap[media.id] || [], page.name));
                });
              }
              await MetaRepository.savePosts(normalizedIg);
              totalPostsSaved += normalizedIg.length;
            }
          }
          await new Promise(resolve => setTimeout(resolve, 200));
        } catch (e: any) {
          logger.error(`⚠️ Error al procesar página ${page.name} (${page.id}): ${e.message}`);
        }
      }

      return {
        success: true,
        summary: {
          ad_accounts: adAccounts.length,
          ads_records: totalAdsSaved,
          pages: pages.length,
          organic_posts: totalPostsSaved
        }
      };
    } catch (error: any) {
      logger.error(`🚨 Error en Meta Business Sync: ${error.message}`);
      throw error;
    }
  }

  // --- MÉTODOS DE EXTRACCIÓN (API CALLS) ---

  private async getAdAccounts(): Promise<any[]> {
    const params: any = { access_token: this.systemToken, fields: 'id,account_id,name' };
    if (config.META_APP_ID) params.app_id = config.META_APP_ID;

    const owned = await this.apiClient.get(`/${this.businessId}/owned_ad_accounts`, { params });
    const client = await this.apiClient.get(`/${this.businessId}/client_ad_accounts`, { params });
    return [...(owned.data.data || []), ...(client.data.data || [])];
  }

  private async fetchAdInsights(accountId: string, start: string, end: string): Promise<any[]> {
    let allData: any[] = [];
    const params: any = {
      access_token: this.systemToken,
      level: 'ad',
      time_range: JSON.stringify({ since: start, until: end }),
      fields: 'ad_id,ad_name,adset_name,campaign_name,impressions,reach,clicks,ctr,spend,actions',
      breakdowns: 'publisher_platform',
      limit: 100
    };

    if (config.META_APP_ID) {
      params.app_id = config.META_APP_ID;
    }

    let response = await this.apiClient.get(`/${accountId}/insights`, { params });
    while (response.data?.data) {
      allData = allData.concat(response.data.data);
      if (response.data.paging?.next) {
        response = await this.apiClient.get(response.data.paging.next);
      } else break;
    }
    return allData;
  }

  private async getPages(): Promise<any[]> {
    const params: any = { access_token: this.systemToken, fields: 'id,name,access_token' };
    if (config.META_APP_ID) params.app_id = config.META_APP_ID;

    const owned = await this.apiClient.get(`/${this.businessId}/owned_pages`, { params });
    const client = await this.apiClient.get(`/${this.businessId}/client_pages`, { params });
    return [...(owned.data.data || []), ...(client.data.data || [])];
  }

  private async fetchFacebookPosts(pageId: string, pageToken: string, start: string, end: string): Promise<any[]> {
    const res = await this.apiClient.get(`/${pageId}/posts`, {
      params: {
        access_token: pageToken,
        fields: 'id,message,created_time,full_picture,permalink_url',
        since: start,
        until: end,
        limit: 100
      }
    });
    return res.data.data || [];
  }

  private async fetchFacebookPostInsights(postId: string, pageToken: string): Promise<any[]> {
    try {
      const res = await this.apiClient.get(`/${postId}/insights`, {
        params: {
          access_token: pageToken,
          metric: 'post_impressions,post_impressions_unique,post_engaged_users'
        }
      });
      return res.data.data || [];
    } catch (e: any) {
      return [];
    }
  }

  private async fetchBulkPostInsights(postIds: string[], pageToken: string): Promise<Record<string, any[]>> {
    try {
      const res = await this.apiClient.get('/', {
        params: {
          access_token: pageToken,
          ids: postIds.join(','),
          fields: 'insights{name,values}'
        }
      });
      
      const map: Record<string, any[]> = {};
      Object.keys(res.data).forEach(id => {
        map[id] = res.data[id].insights?.data || [];
      });
      return map;
    } catch (e: any) {
      logger.error(`Error in fetchBulkPostInsights: ${e.message}`);
      return {};
    }
  }

  private async fetchBulkInstagramInsights(mediaIds: string[], pageToken: string): Promise<Record<string, any[]>> {
    try {
      const res = await this.apiClient.get('/', {
        params: {
          access_token: pageToken,
          ids: mediaIds.join(','),
          fields: 'insights.metric(impressions,reach,engagement,video_views,saved)'
        }
      });

      const map: Record<string, any[]> = {};
      Object.keys(res.data).forEach(id => {
        map[id] = res.data[id].insights?.data || [];
      });
      return map;
    } catch (e: any) {
      logger.error(`Error in fetchBulkInstagramInsights: ${e.message}`);
      return {};
    }
  }

  private async syncOrganicFollowers(pageId: string, clientName: string, pageToken: string, date: string) {
    try {
      const pageRes = await this.apiClient.get(`/${pageId}`, {
        params: { access_token: pageToken, fields: 'fan_count' }
      });
      const fanCount = pageRes.data.fan_count || 0;

      const insightsRes = await this.apiClient.get(`/${pageId}/insights`, {
        params: {
          access_token: pageToken,
          metric: 'page_fan_adds_unique',
          period: 'day',
          until: date
        }
      });
      const newFans = insightsRes.data.data?.[0]?.values?.[0]?.value || 0;

      await MetaRepository.saveOrganicMetrics({
        source: 'facebook',
        client: clientName,
        date,
        followers_count: fanCount,
        new_followers: newFans
      });
    } catch (e: any) {
      logger.error(`Error syncOrganicFollowers for ${clientName}: ${e.message}`);
    }
  }

  private async syncInstagramFollowers(igId: string, clientName: string, pageToken: string, date: string) {
    try {
      const igRes = await this.apiClient.get(`/${igId}`, {
        params: { access_token: pageToken, fields: 'followers_count' }
      });
      const followersCount = igRes.data.followers_count || 0;

      const insightsRes = await this.apiClient.get(`/${igId}/insights`, {
        params: {
          access_token: pageToken,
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
    } catch (e: any) {
      logger.error(`Error syncInstagramFollowers for ${clientName}: ${e.message}`);
    }
  }

  private async getInstagramAccountId(pageId: string, pageToken: string): Promise<string | null> {
    const res = await this.apiClient.get(`/${pageId}`, {
      params: { access_token: pageToken, fields: 'instagram_business_account' }
    });
    return res.data.instagram_business_account?.id || null;
  }

  private async fetchInstagramMedia(igId: string, pageToken: string, start: string, end: string): Promise<any[]> {
    // Nota: La API de IG Media no soporta 'since'/'until' directamente en el endpoint /media.
    // Se debe filtrar manualmente o usar limit y paginación si se requiere un rango exacto.
    // Para v25.0, intentaremos pasarlos como params.
    const res = await this.apiClient.get(`/${igId}/media`, {
      params: {
        access_token: pageToken,
        fields: 'id,caption,media_type,media_url,permalink,timestamp',
        since: start,
        until: end,
        limit: 100
      }
    });
    return res.data.data || [];
  }

  private async fetchInstagramInsights(mediaId: string, pageToken: string): Promise<any[]> {
    try {
      const res = await this.apiClient.get(`/${mediaId}/insights`, {
        params: {
          access_token: pageToken,
          metric: 'impressions,reach,engagement,video_views'
        }
      });
      const data = res.data.data || [];
      logger.debug(`Raw IG Insights for ${mediaId}:`, { data });
      return data;
    } catch (e) {
      return [];
    }
  }
}
