import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';

export interface MetaAdAccountData {
  brandId?: string | null;
  meta_account_id?: string | null;
  ad_account_id: string;
  name?: string | null;
  account_id?: string | null;
  access_token: string;
  scope?: string | null;
  source?: string | null;
  expires_at?: Date | null;
}

export class MetaAdAccountRepository {
  static async upsert(data: MetaAdAccountData) {
    const id = crypto.randomUUID();
    return prisma.$executeRaw`
      INSERT INTO "meta_ad_accounts" (
        "id", "brandId", "meta_account_id", "ad_account_id", "name", "account_id",
        "access_token", "scope", "source", "expires_at", "updated_at"
      ) VALUES (
        ${id}, ${data.brandId ?? null}, ${data.meta_account_id ?? null}, ${data.ad_account_id},
        ${data.name ?? null}, ${data.account_id ?? null}, ${data.access_token},
        ${data.scope ?? null}, ${data.source ?? 'meta'}, ${data.expires_at ?? null}, NOW()
      )
      ON CONFLICT ("ad_account_id") DO UPDATE SET
        "brandId" = EXCLUDED."brandId",
        "meta_account_id" = EXCLUDED."meta_account_id",
        "name" = EXCLUDED."name",
        "account_id" = EXCLUDED."account_id",
        "access_token" = EXCLUDED."access_token",
        "scope" = EXCLUDED."scope",
        "source" = EXCLUDED."source",
        "expires_at" = EXCLUDED."expires_at",
        "needs_reconnect" = false,
        "updated_at" = NOW()
    `;
  }

  static async findAll(filters?: { brandId?: string }) {
    const brandFilter = filters?.brandId
      ? Prisma.sql`WHERE maa."brandId" = ${filters.brandId}`
      : Prisma.empty;

    return prisma.$queryRaw<any[]>`
      SELECT
        maa.*,
        ma."page_id",
        ma."page_name",
        b.id AS brand_id,
        b.name AS brand_name,
        b.slug AS brand_slug,
        b.agency AS brand_agency
      FROM "meta_ad_accounts" maa
      LEFT JOIN "meta_accounts" ma ON ma.id = maa."meta_account_id"
      LEFT JOIN "brands" b ON b.id = maa."brandId"
      ${brandFilter}
      ORDER BY b.name ASC NULLS LAST, maa."name" ASC NULLS LAST
    `;
  }

  static async findByBrand(brandId: string) {
    return this.findAll({ brandId });
  }

  static async updateLastSynced(id: string) {
    return prisma.$executeRaw`
      UPDATE "meta_ad_accounts"
      SET "last_synced_at" = NOW(), "updated_at" = NOW()
      WHERE "id" = ${id}
    `;
  }
}
