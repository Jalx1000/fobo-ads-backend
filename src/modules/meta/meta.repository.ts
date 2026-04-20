import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

export class MetaRepository {
  static async saveMetrics(metrics: any[]) { // Using any[] to bypass initial linter issues
    try {
      logger.info(`Saving ${metrics.length} metrics to the database...`);
      
      const operations = metrics.map((metric) =>
        prisma.metric.upsert({
          where: {
            metric_unique_constraint: {
              source: metric.source,
              platform: metric.platform ?? 'all',
              client: (metric as any).client,
              date: metric.date,
              campaign: metric.campaign,
              adset: metric.adset ?? '',
              ad: metric.ad ?? '',
              ad_id: metric.ad_id ?? '',
            },
          } as any,
          update: {
            impressions: metric.impressions,
            reach: metric.reach,
            clicks: metric.clicks,
            ctr: metric.ctr,
            spend: metric.spend,
            conversions: metric.conversions,
            cost_per_result: metric.cost_per_result,
          },
          create: {
            ...metric,
            client: (metric as any).client
          },
        })
      );

      const results = await prisma.$transaction(operations);
      logger.info(`Successfully saved ${results.length} metrics.`);
      return results;
    } catch (error: any) {
      logger.error(`Error saving metrics to the database: ${error.message}`);
      throw error;
    }
  }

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
      logger.error(`Error saving organic metrics: ${error.message}`);
      throw error;
    }
  }

  static async savePosts(posts: any[]) {
    try {
      const operations = posts.map((post) =>
        (prisma as any).post.upsert({
          where: { external_id: post.external_id },
          update: {
            title: post.title,
            content: post.content,
            author: post.author,
            author_image: post.author_image,
            type: post.type,
            status: post.status,
            image_url: post.image_url,
            permalink: post.permalink,
            published_at: post.published_at,
            impressions: post.impressions,
            reach: post.reach,
            engagements: post.engagements,
            clicks: post.clicks,
            engagement_rate: post.engagement_rate,
            platform: post.platform,
            client: post.client,
          },
          create: post,
        })
      );
      return await prisma.$transaction(operations);
    } catch (error: any) {
      logger.error(`Error saving posts to database: ${error.message}`);
      throw error;
    }
  }
}
