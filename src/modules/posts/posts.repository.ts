import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';
import { z } from 'zod';

const postSchema = z.object({
  external_id: z.string(),
  source: z.enum(['facebook', 'instagram']),
  platform: z.string().optional(),
  client: z.string().default('PowerPlate'),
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
  likes: z.number().default(0),
  comments: z.number().default(0),
  shares: z.number().default(0),
  clicks: z.number().default(0),
  engagement_rate: z.number().default(0),
});

export class PostsRepository {
  static async saveMetricsBulk(posts: any[]) {
    try {
      logger.info(`💾 [PERSISTENCIA] Iniciando guardado de ${posts.length} publicaciones en la tabla 'posts'...`);
      
      const results = [];
      for (const post of posts) {
        try {
          // Validación de esquema antes de guardar
          const validatedPost = postSchema.parse(post);
          
          const res = await (prisma as any).post.upsert({
            where: { external_id: validatedPost.external_id },
            update: {
              title: validatedPost.title,
              content: validatedPost.content,
              author: validatedPost.author,
              author_image: validatedPost.author_image,
              type: validatedPost.type,
              status: validatedPost.status,
              image_url: validatedPost.image_url,
              permalink: validatedPost.permalink,
              published_at: validatedPost.published_at,
              impressions: validatedPost.impressions,
              reach: validatedPost.reach,
              engagements: validatedPost.engagements,
              likes: validatedPost.likes,
              comments: validatedPost.comments,
              shares: validatedPost.shares,
              clicks: validatedPost.clicks,
              engagement_rate: validatedPost.engagement_rate,
              platform: validatedPost.platform,
            },
            create: validatedPost,
          });
          results.push(res);
          logger.debug(`✅ [PERSISTENCIA] Post guardado: ${validatedPost.external_id} | Tipo: ${validatedPost.type}`);
        } catch (valError: any) {
          logger.error(`❌ [VALIDACIÓN] Falló el esquema para el post ${post.external_id}: ${valError.message}`);
        }
      }

      logger.info(`📊 [PERSISTENCIA] Proceso finalizado: ${results.length} publicaciones persistidas con éxito.`);
      return results;
    } catch (error: any) {
      logger.error(`🚨 [PERSISTENCIA] Error fatal en saveMetricsBulk: ${error.message}`);
      throw error;
    }
  }
}
