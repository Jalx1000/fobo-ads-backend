import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';
import { z } from 'zod';

const postSchema = z.object({
  external_id: z.string(),
  source: z.string(),
  platform: z.string().optional().nullable(),
  client: z.string(),
  title: z.string().nullable().optional(),
  content: z.string().nullable().optional(),
  author: z.string().nullable().optional(),
  author_image: z.string().nullable().optional(),
  type: z.string(),
  status: z.string(),
  image_url: z.string().nullable().optional(),
  permalink: z.string().nullable().optional(),
  published_at: z.date(),
  impressions: z.number().default(0),
  reach: z.number().default(0),
  engagements: z.number().default(0),
  clicks: z.number().default(0),
  engagement_rate: z.number().default(0),
});

export class MetaRepository {
  /**
   * Guarda métricas de anuncios (Publicidad pagada)
   */
  static async saveMetrics(metrics: any[]) {
    try {
      logger.info(`💾 Persistiendo ${metrics.length} métricas de anuncios...`);
      
      const operations = metrics.map((metric) =>
        (prisma as any).metric.upsert({
          where: {
            metric_unique_constraint: {
              source: metric.source,
              platform: metric.platform,
              client: metric.client,
              date: metric.date,
              campaign: metric.campaign ?? '',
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
            image_url: metric.image_url,
          },
          create: metric,
        })
      );

      return await prisma.$transaction(operations);
    } catch (error: any) {
      logger.error(`❌ Error en MetaRepository.saveMetrics: ${error.message}`);
      throw error;
    }
  }

  /**
   * Guarda métricas orgánicas de seguidores (fans/followers)
   */
  static async saveOrganicMetrics(data: {
    source: string;
    client: string;
    date: string;
    followers_count: number;
    new_followers: number;
  }) {
    try {
      return await (prisma as any).organicMetric.upsert({
        where: {
          organic_unique_constraint: {
            source: data.source,
            client: data.client,
            date: data.date,
          },
        },
        update: {
          followers_count: data.followers_count,
          new_followers: data.new_followers,
        },
        create: data,
      });
    } catch (error: any) {
      logger.error(`❌ Error en MetaRepository.saveOrganicMetrics: ${error.message}`);
      throw error;
    }
  }

  /**
   * Guarda posts orgánicos de FB e IG
   */
  static async savePosts(posts: any[]) {
    try {
      logger.info(`💾 Persistiendo ${posts.length} posts orgánicos...`);
      
      const results = [];
      for (const post of posts) {
        try {
          const validated = postSchema.parse(post);
          const res = await (prisma as any).post.upsert({
            where: { external_id: validated.external_id },
            update: {
              title: validated.title,
              content: validated.content,
              author: validated.author,
              type: validated.type,
              status: validated.status,
              image_url: validated.image_url,
              permalink: validated.permalink,
              published_at: validated.published_at,
              impressions: validated.impressions,
              reach: validated.reach,
              engagements: validated.engagements,
              engagement_rate: validated.engagement_rate,
              client: validated.client,
              platform: validated.platform,
              source: validated.source
            },
            create: validated,
          });
          results.push(res);
        } catch (e: any) {
          logger.error(`⚠️ Error validando/guardando post ${post.external_id}: ${e.message}`);
        }
      }
      return results;
    } catch (error: any) {
      logger.error(`❌ Error en MetaRepository.savePosts: ${error.message}`);
      throw error;
    }
  }
}
