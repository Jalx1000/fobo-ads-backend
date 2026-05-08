import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';

function isMissingTiktokBusinessTable(error: any): boolean {
  return error?.code === 'P2010' && String(error?.meta?.message || error?.message || '').includes('tiktok_business_accounts');
}

export class TiktokBusinessRepository {
  private static mapAccount(row: any): any {
    if (!row) return null;
    return {
      id: row.id,
      brandId: row.brandId,
      advertiser_id: row.advertiser_id,
      advertiser_name: row.advertiser_name,
      access_token: row.access_token,
      refresh_token: row.refresh_token,
      token_type: row.token_type,
      scope: row.scope,
      expires_at: row.expires_at,
      refresh_expires_at: row.refresh_expires_at,
      needs_reconnect: row.needs_reconnect,
      sync_enabled: row.sync_enabled,
      last_synced_at: row.last_synced_at,
      connected_at: row.connected_at,
      updated_at: row.updated_at,
      brand: row.brand_id ? {
        id: row.brand_id,
        name: row.brand_name,
        slug: row.brand_slug,
        agency: row.brand_agency,
      } : null,
    };
  }

  static async upsertAdvertiser(data: {
    advertiserId: string;
    advertiserName?: string;
    accessToken: string;
    refreshToken?: string;
    expiresAt?: Date;
    refreshExpiresAt?: Date;
    scope?: unknown;
  }) {
    const scope = typeof data.scope === 'string'
      ? data.scope
      : data.scope == null
        ? undefined
        : JSON.stringify(data.scope);
    const id = crypto.randomUUID();

    const rows = await prisma.$queryRaw<any[]>`
      INSERT INTO "tiktok_business_accounts" (
        "id", "advertiser_id", "advertiser_name", "access_token", "refresh_token",
        "expires_at", "refresh_expires_at", "scope", "updated_at"
      )
      VALUES (
        ${id}, ${data.advertiserId}, ${data.advertiserName || data.advertiserId},
        ${data.accessToken}, ${data.refreshToken ?? null}, ${data.expiresAt ?? null},
        ${data.refreshExpiresAt ?? null}, ${scope ?? null}, NOW()
      )
      ON CONFLICT ("advertiser_id") DO UPDATE SET
        "advertiser_name" = EXCLUDED."advertiser_name",
        "access_token" = EXCLUDED."access_token",
        "refresh_token" = EXCLUDED."refresh_token",
        "expires_at" = EXCLUDED."expires_at",
        "refresh_expires_at" = EXCLUDED."refresh_expires_at",
        "scope" = EXCLUDED."scope",
        "needs_reconnect" = false,
        "updated_at" = NOW()
      RETURNING *
    `;
    return rows[0];
  }

  static async getAccounts(filters?: { brandId?: string; assignedOnly?: boolean }) {
    const brandFilter = filters?.brandId
      ? Prisma.sql`AND tba."brandId" = ${filters.brandId}`
      : Prisma.empty;
    const assignedFilter = filters?.assignedOnly
      ? Prisma.sql`AND tba."brandId" IS NOT NULL`
      : Prisma.empty;

    try {
      const rows = await prisma.$queryRaw<any[]>`
        SELECT
          tba.*,
          b.id AS brand_id,
          b.name AS brand_name,
          b.slug AS brand_slug,
          b.agency AS brand_agency
        FROM "tiktok_business_accounts" tba
        LEFT JOIN "brands" b ON b.id = tba."brandId"
        WHERE tba."sync_enabled" = true
        ${brandFilter}
        ${assignedFilter}
        ORDER BY b.name ASC NULLS LAST, tba."advertiser_name" ASC
      `;
      return rows.map(row => this.mapAccount(row));
    } catch (error: any) {
      if (isMissingTiktokBusinessTable(error)) return [];
      throw error;
    }
  }

  static async findAccount(id: string) {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        tba.*,
        b.id AS brand_id,
        b.name AS brand_name,
        b.slug AS brand_slug,
        b.agency AS brand_agency
      FROM "tiktok_business_accounts" tba
      LEFT JOIN "brands" b ON b.id = tba."brandId"
      WHERE tba.id = ${id} AND tba."sync_enabled" = true
      LIMIT 1
    `;
    return this.mapAccount(rows[0]);
  }

  static async findAccountForBrand(brandId: string) {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        tba.*,
        b.id AS brand_id,
        b.name AS brand_name,
        b.slug AS brand_slug,
        b.agency AS brand_agency
      FROM "tiktok_business_accounts" tba
      LEFT JOIN "brands" b ON b.id = tba."brandId"
      WHERE tba."brandId" = ${brandId} AND tba."sync_enabled" = true
      ORDER BY tba."advertiser_name" ASC
      LIMIT 1
    `;
    return this.mapAccount(rows[0]);
  }

  static async saveMetrics(metrics: Prisma.MetricCreateManyInput[]) {
    const operations = metrics.map((metric) =>
      prisma.metric.upsert({
        where: {
          metric_unique_constraint: {
            source: metric.source,
            platform: metric.platform ?? 'ads',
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
          content: metric.content ?? null,
          image_url: metric.image_url ?? null,
          permalink: metric.permalink ?? null,
          impressions: metric.impressions ?? 0,
          reach: metric.reach ?? 0,
          clicks: metric.clicks ?? 0,
          ctr: metric.ctr ?? 0,
          cpm: metric.cpm ?? 0,
          spend: metric.spend ?? 0,
          conversions: metric.conversions ?? 0,
          engagements: metric.engagements ?? 0,
          cost_per_result: metric.cost_per_result ?? 0,
        },
        create: metric,
      })
    );

    return prisma.$transaction(operations);
  }

  static async updateLastSynced(accountId: string) {
    return prisma.$executeRaw`
      UPDATE "tiktok_business_accounts"
      SET "last_synced_at" = NOW(), "updated_at" = NOW()
      WHERE "id" = ${accountId}
    `;
  }
}
