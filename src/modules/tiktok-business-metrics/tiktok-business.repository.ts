import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';
import { TiktokDemographicInput } from './tiktok-business.transformer';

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
  // new video + audience fields
  video_plays?: number;
  video_watched_2s?: number;
  video_watched_6s?: number;
  video_views_p25?: number;
  video_views_p50?: number;
  video_views_p75?: number;
  video_views_p100?: number;
  average_video_play?: number;
  frequency?: number;
  profile_visits?: number;
  followers_gained?: number;
  likes?: number;
  comments?: number;
  shares?: number;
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
        batch.map((m) =>
          prisma.$executeRaw`
            INSERT INTO "tiktok_business_metrics" (
              "id","client","type","date","campaign","adset","ad","ad_id",
              "objective","content","image_url","permalink","impressions",
              "reach","clicks","ctr","cpm","spend","conversions","engagements","cost_per_result",
              "video_plays","video_watched_2s","video_watched_6s",
              "video_views_p25","video_views_p50","video_views_p75","video_views_p100",
              "average_video_play","frequency","profile_visits","followers_gained",
              "likes","comments","shares"
            )
            VALUES (
              ${crypto.randomUUID()},
              ${m.client}, ${m.type ?? 'ad'}, ${m.date},
              ${m.campaign ?? ''}, ${m.adset ?? ''}, ${m.ad ?? ''}, ${m.ad_id ?? ''},
              ${m.objective ?? null}, ${m.content ?? null}, ${m.image_url ?? null}, ${m.permalink ?? null},
              ${Math.round(m.impressions ?? 0)}, ${Math.round(m.reach ?? 0)},
              ${Math.round(m.clicks ?? 0)}, ${m.ctr ?? 0}, ${m.cpm ?? 0}, ${m.spend ?? 0},
              ${Math.round(m.conversions ?? 0)}, ${Math.round(m.engagements ?? 0)}, ${m.cost_per_result ?? 0},
              ${Math.round(m.video_plays ?? 0)}, ${Math.round(m.video_watched_2s ?? 0)},
              ${Math.round(m.video_watched_6s ?? 0)}, ${Math.round(m.video_views_p25 ?? 0)},
              ${Math.round(m.video_views_p50 ?? 0)}, ${Math.round(m.video_views_p75 ?? 0)},
              ${Math.round(m.video_views_p100 ?? 0)}, ${m.average_video_play ?? 0},
              ${m.frequency ?? 0}, ${Math.round(m.profile_visits ?? 0)},
              ${Math.round(m.followers_gained ?? 0)},
              ${Math.round(m.likes ?? 0)}, ${Math.round(m.comments ?? 0)}, ${Math.round(m.shares ?? 0)}
            )
            ON CONFLICT ("client","date","campaign","adset","ad","ad_id")
            DO UPDATE SET
              "objective"="objective","impressions"=EXCLUDED."impressions","reach"=EXCLUDED."reach",
              "clicks"=EXCLUDED."clicks","ctr"=EXCLUDED."ctr","cpm"=EXCLUDED."cpm",
              "spend"=EXCLUDED."spend","conversions"=EXCLUDED."conversions",
              "engagements"=EXCLUDED."engagements","cost_per_result"=EXCLUDED."cost_per_result",
              "video_plays"=EXCLUDED."video_plays","video_watched_2s"=EXCLUDED."video_watched_2s",
              "video_watched_6s"=EXCLUDED."video_watched_6s","video_views_p25"=EXCLUDED."video_views_p25",
              "video_views_p50"=EXCLUDED."video_views_p50","video_views_p75"=EXCLUDED."video_views_p75",
              "video_views_p100"=EXCLUDED."video_views_p100","average_video_play"=EXCLUDED."average_video_play",
              "frequency"=EXCLUDED."frequency","profile_visits"=EXCLUDED."profile_visits",
              "followers_gained"=EXCLUDED."followers_gained",
              "likes"=EXCLUDED."likes","comments"=EXCLUDED."comments","shares"=EXCLUDED."shares"
          `,
        ),
      );

      upserted += batch.length;
      logger.debug(`[tiktok-business-metrics] upserted ${upserted}/${metrics.length}`);
    }

    return upserted;
  }

  static async upsertDemographics(rows: TiktokDemographicInput[]): Promise<number> {
    if (!rows.length) return 0;
    for (const r of rows) {
      await prisma.$executeRaw`
        INSERT INTO "tiktok_business_demographics"
          ("id","advertiser_id","brandId","date","dimension","value",
           "impressions","spend","clicks","conversions","reach")
        VALUES (
          ${crypto.randomUUID()}, ${r.advertiser_id}, ${r.brandId ?? null},
          ${r.date}, ${r.dimension}, ${r.value},
          ${r.impressions}, ${r.spend}, ${r.clicks}, ${r.conversions}, ${r.reach}
        )
        ON CONFLICT ("advertiser_id","date","dimension","value")
        DO UPDATE SET
          "brandId"     = EXCLUDED."brandId",
          "impressions" = EXCLUDED."impressions",
          "spend"       = EXCLUDED."spend",
          "clicks"      = EXCLUDED."clicks",
          "conversions" = EXCLUDED."conversions",
          "reach"       = EXCLUDED."reach"
      `;
    }
    return rows.length;
  }

  static async getDemographics(advertiserId: string, dateStart: string, dateEnd: string) {
    return prisma.$queryRaw<{ dimension: string; value: string; impressions: number; spend: number; clicks: number; conversions: number; reach: number }[]>`
      SELECT dimension, value,
        SUM(impressions)::int AS impressions,
        SUM(spend)::float     AS spend,
        SUM(clicks)::int      AS clicks,
        SUM(conversions)::int AS conversions,
        SUM(reach)::int       AS reach
      FROM tiktok_business_demographics
      WHERE advertiser_id = ${advertiserId}
        AND date >= ${dateStart}
        AND date <= ${dateEnd}
      GROUP BY dimension, value
      ORDER BY dimension, impressions DESC
    `;
  }

  static async getDemographicsByBrand(brandId: string, dateStart: string, dateEnd: string) {
    return prisma.$queryRaw<{ dimension: string; value: string; impressions: number; spend: number; conversions: number }[]>`
      SELECT d.dimension, d.value,
        SUM(d.impressions)::int AS impressions,
        SUM(d.spend)::float     AS spend,
        SUM(d.conversions)::int AS conversions
      FROM tiktok_business_demographics d
      JOIN tiktok_business_accounts a ON a.advertiser_id = d.advertiser_id
      WHERE a."brandId" = ${brandId}
        AND d.date >= ${dateStart}
        AND d.date <= ${dateEnd}
      GROUP BY d.dimension, d.value
      ORDER BY d.dimension, impressions DESC
    `;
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
