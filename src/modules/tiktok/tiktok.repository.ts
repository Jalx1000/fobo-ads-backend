import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class TiktokRepository {
  /**
   * Obtiene todas las cuentas TikTok vinculadas
   */
  static async getAllClients() {
    try {
      return await prisma.tiktokAccount.findMany({
        select: {
          open_id: true,
          display_name: true,
          avatar_url: true,
          follower_count: true,
          video_count: true,
          expires_at: true,
          updatedAt: true,
        },
      });
    } catch (error: any) {
      logger.error(`Error al obtener todas las cuentas TikTok: ${error.message}`);
      throw error;
    }
  }

  /**
   * Actualiza las estadísticas de perfil en la base de datos
   */
  static async updateProfileStats(open_id: string, data: {
    display_name?: string | null;
    avatar_url?: string | null;
    follower_count?: number;
    following_count?: number;
    likes_count?: number;
    video_count?: number;
  }) {
    try {
      return await prisma.tiktokAccount.update({
        where: { open_id },
        data,
      });
    } catch (error: any) {
      logger.error(`Error al actualizar estadísticas de perfil TikTok para ${open_id}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Guarda métricas de TikTok en la tabla unificada (manteniendo compatibilidad con el esquema de ads si es necesario)
   */
  static async saveMetrics(metrics: any[]) {
    try {
      logger.info(`Guardando ${metrics.length} métricas de TikTok en la base de datos...`);
      
      const operations = metrics.map((metric) =>
        prisma.metric.upsert({
          where: {
            metric_unique_constraint: {
              source: metric.source,
              platform: metric.platform ?? 'all',
              client: metric.client,
              date: metric.date,
              campaign: metric.campaign || '',
              adset: metric.adset ?? '',
              ad: metric.ad ?? '',
              ad_id: metric.ad_id ?? '',
            },
          },
          update: {
            impressions: metric.impressions,
            reach: metric.reach,
            clicks: metric.clicks,
            ctr: metric.ctr,
            spend: metric.spend,
            conversions: metric.conversions,
            cost_per_result: metric.cost_per_result,
          },
          create: metric,
        })
      );

      const results = await prisma.$transaction(operations);
      logger.info(`Sincronización de métricas TikTok completada con éxito.`);
      return results;
    } catch (error: any) {
      logger.error(`Error al guardar métricas de TikTok: ${error.message}`);
      throw error;
    }
  }
}
