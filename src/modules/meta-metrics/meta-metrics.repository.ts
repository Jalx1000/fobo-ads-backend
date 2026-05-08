import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';
import { MetaMetricInput } from './meta-metrics.transformer';

const BATCH_SIZE = 50;

export interface MetaMetricFilters {
  brandIds?: string[];
  clients?: string[];
  platform?: string;
  startDate?: string;
  endDate?: string;
}

function listFilter(column: string, values?: string[]) {
  const filtered = (values || []).filter(Boolean);
  if (!filtered.length) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.raw(column)} IN (${Prisma.join(filtered)})`;
}

function dateFilter(filters: MetaMetricFilters) {
  if (filters.startDate && filters.endDate) {
    return Prisma.sql`AND "date" >= ${filters.startDate} AND "date" <= ${filters.endDate}`;
  }
  if (filters.startDate) return Prisma.sql`AND "date" >= ${filters.startDate}`;
  if (filters.endDate) return Prisma.sql`AND "date" <= ${filters.endDate}`;
  return Prisma.empty;
}

function platformFilter(platform?: string) {
  return platform && platform !== 'all'
    ? Prisma.sql`AND "platform" = ${platform}`
    : Prisma.empty;
}

function metaWhere(filters: MetaMetricFilters) {
  return Prisma.sql`
    WHERE "type" = 'ad'
    ${listFilter('"brandId"', filters.brandIds)}
    ${listFilter('"client"', filters.clients)}
    ${dateFilter(filters)}
    ${platformFilter(filters.platform)}
  `;
}

export class MetaMetricsRepository {
  static async upsertMetrics(metrics: MetaMetricInput[]): Promise<number> {
    let upserted = 0;

    for (let i = 0; i < metrics.length; i += BATCH_SIZE) {
      const batch = metrics.slice(i, i + BATCH_SIZE);
      await prisma.$transaction(
        batch.map((metric) =>
          prisma.$executeRaw`
            INSERT INTO "meta_metrics" (
              "id", "brandId", "meta_account_id", "ad_account_id", "client", "platform", "type",
              "date", "campaign", "adset", "ad", "ad_id", "objective", "image_url",
              "impressions", "reach", "clicks", "ctr", "cpm", "spend", "conversions",
              "engagements", "cost_per_result", "updated_at"
            )
            VALUES (
              ${crypto.randomUUID()},
              ${metric.brandId ?? null},
              ${metric.meta_account_id ?? null},
              ${metric.ad_account_id ?? ''},
              ${metric.client},
              ${metric.platform ?? 'all'},
              ${metric.type ?? 'ad'},
              ${metric.date},
              ${metric.campaign ?? ''},
              ${metric.adset ?? ''},
              ${metric.ad ?? ''},
              ${metric.ad_id ?? ''},
              ${metric.objective ?? null},
              ${metric.image_url ?? null},
              ${Math.round(metric.impressions ?? 0)},
              ${Math.round(metric.reach ?? 0)},
              ${Math.round(metric.clicks ?? 0)},
              ${metric.ctr ?? 0},
              ${metric.cpm ?? 0},
              ${metric.spend ?? 0},
              ${Math.round(metric.conversions ?? 0)},
              ${Math.round(metric.engagements ?? 0)},
              ${metric.cost_per_result ?? 0},
              NOW()
            )
            ON CONFLICT ("ad_account_id", "date", "platform", "campaign", "adset", "ad", "ad_id")
            DO UPDATE SET
              "brandId" = EXCLUDED."brandId",
              "meta_account_id" = EXCLUDED."meta_account_id",
              "client" = EXCLUDED."client",
              "objective" = EXCLUDED."objective",
              "image_url" = EXCLUDED."image_url",
              "impressions" = EXCLUDED."impressions",
              "reach" = EXCLUDED."reach",
              "clicks" = EXCLUDED."clicks",
              "ctr" = EXCLUDED."ctr",
              "cpm" = EXCLUDED."cpm",
              "spend" = EXCLUDED."spend",
              "conversions" = EXCLUDED."conversions",
              "engagements" = EXCLUDED."engagements",
              "cost_per_result" = EXCLUDED."cost_per_result",
              "updated_at" = NOW()
          `,
        ),
      );
      upserted += batch.length;
      logger.debug(`[meta-metrics] upserted ${upserted}/${metrics.length}`);
    }

    return upserted;
  }

  static async count(filters: MetaMetricFilters): Promise<number> {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT COUNT(*)::int AS count
      FROM "meta_metrics"
      ${metaWhere(filters)}
    `;
    return Number(rows[0]?.count || 0);
  }

  static async getSummary(filters: MetaMetricFilters) {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("reach"), 0)::float AS reach,
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("clicks"), 0)::float AS clicks,
        COALESCE(SUM("conversions"), 0)::float AS conversions,
        COALESCE(SUM("engagements"), 0)::float AS engagements,
        COUNT(*)::int AS records
      FROM "meta_metrics"
      ${metaWhere(filters)}
    `;
    return this.kpis(rows[0] || {});
  }

  static async getByPlatform(filters: MetaMetricFilters) {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        "platform",
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("reach"), 0)::float AS reach,
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("clicks"), 0)::float AS clicks,
        COALESCE(SUM("conversions"), 0)::float AS conversions,
        COALESCE(SUM("engagements"), 0)::float AS engagements
      FROM "meta_metrics"
      ${metaWhere(filters)}
      GROUP BY "platform"
      ORDER BY spend DESC
    `;
    return rows.map(row => ({ platform: row.platform, ...this.kpis(row) }));
  }

  static async getByBrand(filters: MetaMetricFilters) {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        b.id,
        b.slug,
        b.name,
        b.agency,
        COALESCE(SUM(mm."spend"), 0)::float AS spend,
        COALESCE(SUM(mm."reach"), 0)::float AS reach,
        COALESCE(SUM(mm."impressions"), 0)::float AS impressions,
        COALESCE(SUM(mm."clicks"), 0)::float AS clicks,
        COALESCE(SUM(mm."conversions"), 0)::float AS conversions,
        COALESCE(SUM(mm."engagements"), 0)::float AS engagements
      FROM "meta_metrics" mm
      LEFT JOIN "brands" b ON b.id = mm."brandId"
      ${metaWhere(filters)}
      GROUP BY b.id, b.slug, b.name, b.agency
      ORDER BY spend DESC
    `;
    return rows.map(row => ({
      brand: { id: row.id, slug: row.slug, name: row.name, agency: row.agency },
      ...this.kpis(row),
    }));
  }

  static async getOrganic(clients: string[], start: string, end: string) {
    if (!clients.length) {
      return { facebook: { followers: 0, new_followers: 0 }, instagram: { followers: 0, new_followers: 0 } };
    }
    const rows = await prisma.organicMetric.findMany({
      where: { client: { in: clients }, date: { gte: start, lte: end } },
      orderBy: { date: 'desc' },
    });
    const bySource = (source: string) => rows.filter(row => row.source === source);
    const summarize = (source: string) => {
      const sourceRows = bySource(source);
      const latestByClient = new Map<string, number>();
      for (const row of sourceRows) {
        if (!latestByClient.has(row.client)) latestByClient.set(row.client, row.followers_count);
      }
      return {
        followers: Array.from(latestByClient.values()).reduce((sum, value) => sum + value, 0),
        new_followers: sourceRows.reduce((sum, row) => sum + row.new_followers, 0),
      };
    };

    return {
      facebook: summarize('facebook'),
      instagram: summarize('instagram'),
    };
  }

  static async getTopPosts(clients: string[], start: string, end: string) {
    if (!clients.length) return { byReach: [], byEngagement: [] };
    const where = {
      client: { in: clients },
      source: { in: ['facebook', 'instagram'] },
      published_at: { gte: new Date(`${start}T00:00:00Z`), lte: new Date(`${end}T23:59:59Z`) },
    };
    const [byReach, byEngagement, posts] = await Promise.all([
      prisma.post.findMany({ where, orderBy: { reach: 'desc' }, take: 3 }),
      prisma.post.findMany({ where, orderBy: { engagements: 'desc' }, take: 3 }),
      prisma.post.count({ where }),
    ]);
    return { byReach, byEngagement, posts };
  }

  static async getGeo(filters: MetaMetricFilters & { device?: string }) {
    const clients = (filters.clients || []).filter(Boolean);
    if (!clients.length) return [];
    const deviceFilter = filters.device && filters.device !== 'all'
      ? Prisma.sql`AND "device_platform" = ${filters.device}`
      : Prisma.empty;
    return prisma.$queryRaw<any[]>`
      SELECT
        "country",
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("reach"), 0)::float AS reach,
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("clicks"), 0)::float AS clicks
      FROM "metric_geo"
      WHERE "source" = 'meta'
        AND "country" <> ''
        AND "client" IN (${Prisma.join(clients)})
        ${dateFilter(filters)}
        ${deviceFilter}
      GROUP BY "country"
      ORDER BY spend DESC
    `;
  }

  static async getDevices(filters: MetaMetricFilters) {
    const clients = (filters.clients || []).filter(Boolean);
    if (!clients.length) return [];
    return prisma.$queryRaw<any[]>`
      SELECT
        "device_platform",
        COALESCE(SUM("spend"), 0)::float AS spend,
        COALESCE(SUM("reach"), 0)::float AS reach,
        COALESCE(SUM("impressions"), 0)::float AS impressions,
        COALESCE(SUM("clicks"), 0)::float AS clicks
      FROM "metric_geo"
      WHERE "source" = 'meta'
        AND "device_platform" <> 'all'
        AND "client" IN (${Prisma.join(clients)})
        ${dateFilter(filters)}
      GROUP BY "device_platform"
      ORDER BY spend DESC
    `;
  }

  private static kpis(row: any) {
    const spend = Number(row.spend || 0);
    const reach = Number(row.reach || 0);
    const impressions = Number(row.impressions || 0);
    const clicks = Number(row.clicks || 0);
    const conversions = Number(row.conversions || 0);
    const engagements = Number(row.engagements || 0);
    return {
      spend,
      reach,
      impressions,
      clicks,
      conversions,
      engagements,
      records: Number(row.records || 0),
      cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      cpc: clicks > 0 ? spend / clicks : 0,
      cost_per_result: conversions > 0 ? spend / conversions : 0,
      engagement_rate: impressions > 0 ? (engagements / impressions) * 100 : 0,
    };
  }
}
