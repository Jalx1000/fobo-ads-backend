import axios from 'axios';
import { createAxiosClient } from '../../core/utils/axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { TiktokRepository } from './tiktok.repository';
import { TiktokTransformer } from './tiktok.transformer';
import { TiktokAuthService } from './tiktok.auth.service';

export class TiktokService {
  private readonly API_BASE = 'https://open.tiktokapis.com/v2';
  private readonly marketingApi = createAxiosClient('https://business-api.tiktok.com/open_api/v1.3');
  private tiktokAuthService: TiktokAuthService;

  constructor() {
    this.tiktokAuthService = new TiktokAuthService();
  }

  /**
   * Sincroniza métricas de TikTok Ads (Marketing API) en la tabla unificada `metrics`.
   * Usa el TIKTOK_ACCESS_TOKEN manual del sistema (distinto al OAuth de Login Kit).
   */
  async syncMetrics(startDate: string, endDate: string): Promise<{ success: boolean; message: string; count: number }> {
    if (!config.TIKTOK_ACCESS_TOKEN || !config.TIKTOK_ADVERTISER_ID) {
      throw new Error('TIKTOK_ACCESS_TOKEN or TIKTOK_ADVERTISER_ID not configured');
    }

    logger.info(`Starting TikTok Ads sync from ${startDate} to ${endDate}`);
    const rawData = await this.fetchInsights(startDate, endDate);
    logger.info(`Fetched ${rawData.length} rows from TikTok Marketing API`);

    const transformed = TiktokTransformer.transform(rawData);
    if (transformed.length > 0) {
      await TiktokRepository.saveMetrics(transformed);
    } else {
      logger.info('No TikTok Ads metrics to save.');
    }

    return { success: true, message: `Processed ${transformed.length} TikTok Ads rows`, count: transformed.length };
  }

  private async fetchInsights(startDate: string, endDate: string): Promise<any[]> {
    const url = '/report/integrated/get/';
    const pageSize = 100;
    let allData: any[] = [];
    let page = 1;

    while (true) {
      const params = {
        advertiser_id: config.TIKTOK_ADVERTISER_ID,
        report_type: 'BASIC',
        data_level: 'AUCTION_AD',
        dimensions: JSON.stringify(['stat_time_day', 'campaign_id', 'adgroup_id', 'ad_id']),
        metrics: JSON.stringify([
          'ad_id', 'campaign_name', 'adgroup_name', 'ad_name',
          'objective_type',
          'spend', 'impressions', 'reach', 'clicks',
          'conversion', 'ctr', 'cpm', 'image_url',
          'likes', 'comments', 'shares', 'follows', 'profile_visits',
        ]),
        start_date: startDate,
        end_date: endDate,
        page,
        page_size: pageSize,
      };

      logger.debug(`Fetching TikTok Ads insights page ${page}`);
      const response = await this.marketingApi.get(url, {
        params,
        headers: { 'Access-Token': config.TIKTOK_ACCESS_TOKEN },
      });

      if (response.data?.code !== 0) {
        throw new Error(`TikTok Marketing API error: ${response.data?.message} (code ${response.data?.code})`);
      }

      const list = response.data.data?.list || [];
      allData = allData.concat(list);

      const totalPage = response.data.data?.page_info?.total_page ?? page;
      if (page >= totalPage) break;
      page++;
    }

    return allData;
  }

  /**
   * Obtiene la información detallada del perfil del usuario logueado
   */
  async fetchUserProfile(open_id: string): Promise<any> {
    try {
      const accessToken = await this.tiktokAuthService.getValidAccessToken(open_id);
      
      // Campos solicitados según documentación TikTok v2
      const fields = [
        'open_id',
        'union_id',
        'avatar_url',
        'avatar_url_100',
        'avatar_large_url',
        'display_name',
        'bio_description',
        'profile_deep_link',
        'is_verified',
        'follower_count',
        'following_count',
        'likes_count',
        'video_count'
      ].join(',');

      const response = await axios.get(`${this.API_BASE}/user/info/`, {
        params: { fields },
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      if (!response.data || !response.data.data || !response.data.data.user) {
        throw new Error('Respuesta de usuario inválida de TikTok');
      }

      const userData = response.data.data.user;
      
      // Opcionalmente actualizamos las estadísticas en nuestra base de datos local
      await TiktokRepository.updateProfileStats(open_id, {
        display_name: userData.display_name,
        avatar_url: userData.avatar_url,
        follower_count: userData.follower_count,
        following_count: userData.following_count,
        likes_count: userData.likes_count,
        video_count: userData.video_count
      });

      // Snapshot diario idempotente (útil para bloque histórico)
      try {
        await TiktokRepository.upsertDailySnapshot(open_id, {
          follower_count: userData.follower_count ?? 0,
          following_count: userData.following_count ?? 0,
          likes_count: userData.likes_count ?? 0,
          video_count: userData.video_count ?? 0,
        });
      } catch (e: any) {
        logger.warn(`No se pudo guardar snapshot diario para ${open_id}: ${e.message}`);
      }

      return userData;
    } catch (error: any) {
      logger.error(`Error en fetchUserProfile para ${open_id}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Obtiene la lista paginada de videos del usuario
   */
  async fetchUserVideos(open_id: string, cursor?: string): Promise<any> {
    try {
      const accessToken = await this.tiktokAuthService.getValidAccessToken(open_id);
      
      const fields = [
        'id',
        'create_time',
        'title',
        'cover_image_url',
        'share_url',
        'video_description',
        'duration',
        'height',
        'width',
        'embed_html',
        'embed_link',
        'like_count',
        'comment_count',
        'share_count',
        'view_count'
      ].join(',');

      const response = await axios.post(`${this.API_BASE}/video/list/`, 
        {
          max_count: 20,
          cursor: cursor || undefined
        },
        {
          params: { fields },
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (!response.data || !response.data.data) {
        throw new Error('Respuesta de lista de videos inválida de TikTok');
      }

      return response.data.data;
    } catch (error: any) {
      logger.error(`Error en fetchUserVideos para ${open_id}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Obtiene todos los clientes de TikTok configurados
   */
  async getTiktokAccounts() {
    return await TiktokRepository.getAllClients();
  }

  /**
   * Top N anuncios por objetivo: REACH ordena por impressions, ENGAGEMENT por engagements.
   */
  async getTopAds(params: { objective: 'REACH' | 'ENGAGEMENT'; start: string; end: string; client?: string; limit?: number }) {
    const limit = Math.min(Math.max(params.limit ?? 10, 1), 100);
    return TiktokRepository.getTopAds({ ...params, limit });
  }

  /**
   * Historia de seguidores / likes / videos del perfil, por día o por mes.
   */
  async getProfileHistory(params: { open_id: string; from: string; to: string; granularity: 'day' | 'month' }) {
    return TiktokRepository.getSnapshotHistory(params);
  }

  /**
   * Recorre todas las cuentas TikTok vinculadas y refresca su perfil (lo que genera el snapshot diario).
   * Ideal para ejecutar una vez al día vía cron externo (POST /tiktok/cron/daily).
   */
  async runDailyProfileSync(): Promise<{ total: number; succeeded: number; failed: number; errors: Array<{ open_id: string; error: string }> }> {
    const accounts = await TiktokRepository.getAllClients();
    const errors: Array<{ open_id: string; error: string }> = [];
    let succeeded = 0;

    for (const acc of accounts) {
      try {
        await this.fetchUserProfile(acc.open_id);
        succeeded++;
      } catch (e: any) {
        errors.push({ open_id: acc.open_id, error: e.message || 'unknown' });
        logger.warn(`Daily cron: fallo en ${acc.open_id}: ${e.message}`);
      }
    }

    return { total: accounts.length, succeeded, failed: errors.length, errors };
  }

  // ... (otros métodos existentes de syncMetrics si fueran necesarios en el futuro)
}
