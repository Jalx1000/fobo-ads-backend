import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

const BATCH_SIZE = 50;

export interface TiktokBusinessMetricInput {
  client: string;
  type?: string;
  date: string;
  campaign?: string | null;
  adset?: string | null;
  ad?: string | null;
  ad_id?: string | null;
  objective?: string | null;
  content?: string | null;
  image_url?: string | null;
  permalink?: string | null;
  impressions?: number;
  reach?: number;
  clicks?: number;
  ctr?: number;
  cpm?: number;
  spend?: number;
  conversions?: number;
  engagements?: number;
  cost_per_result?: number;
}

export interface TiktokBusinessMetricFilters {
  client?: string;
  startDate?: string;
  endDate?: string;
}

function dateFilter(filters: TiktokBusinessMetricFilters) {
  if (filters.startDate && filters.endDate) {
    return Prisma.sql`AND "date" >= ${filters.startDate} AND "date" <= ${filters.endDate}`;
  }
  if (filters.startDate) return Prisma.sql`AND "date" >= ${filters.startDate}`;
  if (filters.endDate) return Prisma.sql`AND "date" <= ${filters.endDate}`;
  return Prisma.empty;
}

function clientFilter(filters: TiktokBusinessMetricFilters) {
  return filters.client ? Prisma.sql`AND "client" = ${filters.client}` : Prisma.empty;
}

function whereSql(filters: TiktokBusinessMetricFilters) {
  return Prisma.sql`WHERE "type" = 'ad' ${clientFilter(filters)} ${dateFilter(filters)}`;
}

export class TiktokBusinessMetricsRepository {
  static async upsertMetrics(metrics: TiktokBusinessMetricInput[]): Promise<number> {
    let upserted = 0;

    for (let i = 0; i < metrics.length; i += BATCH_SIZE) {
      const batch = metrics.slice(i, i + BATCH_SIZE);

      await prisma.$transaction(
        batch.map((metric) =>
          prisma.$executeRaw`
            INSERT INTO "tiktok_business_metrics" (
              "id", "client", "type", "date", "campaign", "adset", "ad", "ad_id",
              "objective", "content", "image_url", "permalink", "impressions",
              "reach", "clicks", "ctr", "cpm", "spend", "conversions",
              "engagements", "cost_per_result"
            )
            VALUES (
              ${crypto.randomUUID()},
              ${metric.client},
              ${metric.type ?? 'ad'},
              ${metric.date},
              ${metric.campaign ?? ''},
              ${metric.adset ?? ''},
              ${metric.ad ?? ''},
              ${metric.ad_id ?? ''},
              ${metric.objective ?? null},
              ${metric.content ?? null},
              ${metric.image_url ?? null},
              ${metric.permalink ?? null},
              ${Math.round(metric.impressions ?? 0)},
              ${Math.round(metric.reach ?? 0)},
              ${Math.round(metric.clicks ?? 0)},
              ${metric.ctr ?? 0},
              ${metric.cpm ?? 0},
              ${metric.spend ?? 0},
              ${Math.round(metric.conversions ?? 0)},
              ${Math.round(metric.engagements ?? 0)},
              ${metric.cost_per_result ?? 0}
            )
            ON CONFLICT ("client", "date", "campaign", "adset", "ad", "ad_id")
            DO UPDATE SET
              "objective" = EXCLUDED."objective",
              "content" = EXCLUDED."content",
              "image_url" = EXCLUDED."image_url",
              "permalink" = EXCLUDED."permalink",
              "impressions" = EXCLUDED."impressions",
              "reach" = EXCLUDED."reach",
              "clicks" = EXCLUDED."clicks",
              "ctr" = EXCLUDED."ctr",
              "cpm" = EXCLUDED."cpm",
              "spend" = EXCLUDED."spend",
              "conversions" = EXCLUDED."conversions",
              "engagements" = EXCLUDED."engagements",
              "cost_per_result" = EXCLUDED."cost_per_result"
          `,
        ),
      );

      upserted += batch.length;
      logger.debug(`[tiktok-business-metrics] upserted ${upserted}/${metrics.length}`);
    }

    return upserted;
  }

  static async getMetrics(filters: TiktokBusinessMetricFilters) {
    return prisma.$queryRaw<any[]>`
      SELECT *
      FROM "tiktok_business_metrics"
      ${whereSql(filters)}
      ORDER BY "date" DESC, "spend" DESC
    `;
  }

  static async getSummary(filters: TiktokBusinessMetricFilters) {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("reach"), 0)::float AS reach,
        COALESCE(SUM("clicks"), 0)::float AS clicks,
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("conversions"), 0)::float AS conversions,
        COALESCE(SUM("engagements"), 0)::float AS engagements,
        COUNT(*)::int AS records
      FROM "tiktok_business_metrics"
      ${whereSql(filters)}
    `;
    const row = rows[0] || {};
    const impressions = Number(row.impressions || 0);
    const clicks = Number(row.clicks || 0);
    const spend = Number(row.spend || 0);
    const conversions = Number(row.conversions || 0);
    const engagements = Number(row.engagements || 0);

    return {
      impressions,
      reach: Number(row.reach || 0),
      clicks,
      spend,
      conversions,
      engagements,
      records: Number(row.records || 0),
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      cpc: clicks > 0 ? spend / clicks : 0,
      cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
      cost_per_result: conversions > 0 ? spend / conversions : 0,
      engagement_rate: impressions > 0 ? (engagements / impressions) * 100 : 0,
    };
  }

  static async getDaily(filters: TiktokBusinessMetricFilters) {
    return prisma.$queryRaw<any[]>`
      SELECT
        "date",
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("clicks"), 0)::float AS clicks,
        COALESCE(SUM("conversions"), 0)::float AS conversions,
        COALESCE(SUM("reach"), 0)::float AS reach
      FROM "tiktok_business_metrics"
      ${whereSql(filters)}
      GROUP BY "date"
      ORDER BY "date" ASC
    `;
  }

  static async getCampaigns(filters: TiktokBusinessMetricFilters, limit = 20) {
    return prisma.$queryRaw<any[]>`
      SELECT
        "campaign",
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("clicks"), 0)::float AS clicks,
        COALESCE(SUM("conversions"), 0)::float AS conversions,
        COALESCE(SUM("reach"), 0)::float AS reach,
        CASE WHEN SUM("impressions") > 0 THEN (SUM("clicks")::float / SUM("impressions")) * 100 ELSE 0 END AS ctr,
        CASE WHEN SUM("conversions") > 0 THEN SUM("spend")::float / SUM("conversions") ELSE 0 END AS cost_per_result
      FROM "tiktok_business_metrics"
      ${whereSql(filters)}
      GROUP BY "campaign"
      ORDER BY "spend" DESC
      LIMIT ${limit}
    `;
  }
}
