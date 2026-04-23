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
   * Upsert del snapshot diario de un perfil TikTok (YYYY-MM-DD en UTC).
   * Idempotente por (open_id, date).
   */
  static async upsertDailySnapshot(open_id: string, stats: {
    follower_count: number;
    following_count: number;
    likes_count: number;
    video_count: number;
  }, date?: string) {
    const day = date || new Date().toISOString().slice(0, 10);
    return prisma.tiktokDailySnapshot.upsert({
      where: { tiktok_snapshot_unique: { open_id, date: day } },
      create: { open_id, date: day, ...stats },
      update: stats,
    });
  }

  /**
   * Historia de snapshots de un perfil TikTok en un rango, opcionalmente agregada por mes
   * (para mes, se devuelve el último snapshot de cada YYYY-MM).
   */
  static async getSnapshotHistory(params: {
    open_id: string;
    from: string;
    to: string;
    granularity: 'day' | 'month';
  }) {
    const rows = await prisma.tiktokDailySnapshot.findMany({
      where: { open_id: params.open_id, date: { gte: params.from, lte: params.to } },
      orderBy: { date: 'asc' },
      select: {
        date: true,
        follower_count: true,
        following_count: true,
        likes_count: true,
        video_count: true,
      },
    });

    if (params.granularity === 'day') return rows;

    const lastByMonth = new Map<string, typeof rows[number]>();
    for (const r of rows) {
      lastByMonth.set(r.date.slice(0, 7), r);
    }
    return Array.from(lastByMonth.entries()).map(([month, r]) => ({
      date: month,
      follower_count: r.follower_count,
      following_count: r.following_count,
      likes_count: r.likes_count,
      video_count: r.video_count,
    }));
  }

  /**
   * Obtiene los top N ads de TikTok por impressions (REACH) o engagements (ENGAGEMENT).
   */
  static async getTopAds(params: {
    objective: 'REACH' | 'ENGAGEMENT';
    start: string;
    end: string;
    client?: string;
    limit: number;
  }) {
    const { objective, start, end, client, limit } = params;
    const orderField = objective === 'ENGAGEMENT' ? 'engagements' : 'impressions';

    return prisma.metric.findMany({
      where: {
        source: 'tiktok',
        date: { gte: start, lte: end },
        ...(client ? { client } : {}),
      },
      orderBy: { [orderField]: 'desc' },
      take: limit,
      select: {
        date: true,
        client: true,
        campaign: true,
        adset: true,
        ad: true,
        ad_id: true,
        objective: true,
        image_url: true,
        impressions: true,
        reach: true,
        clicks: true,
        ctr: true,
        cpm: true,
        spend: true,
        conversions: true,
        engagements: true,
        cost_per_result: true,
      },
    });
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
            objective: metric.objective ?? null,
            impressions: metric.impressions,
            reach: metric.reach,
            clicks: metric.clicks,
            ctr: metric.ctr,
            cpm: metric.cpm ?? 0,
            spend: metric.spend,
            conversions: metric.conversions,
            engagements: metric.engagements ?? 0,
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
