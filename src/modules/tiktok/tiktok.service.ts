import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { TiktokRepository } from './tiktok.repository';
import { TiktokAuthService } from './tiktok.auth.service';

export class TiktokService {
  private readonly API_BASE = 'https://open.tiktokapis.com/v2';
  private tiktokAuthService: TiktokAuthService;

  constructor() {
    this.tiktokAuthService = new TiktokAuthService();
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

  // ... (otros métodos existentes de syncMetrics si fueran necesarios en el futuro)
}
