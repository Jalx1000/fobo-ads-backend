import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';

export interface InstagramAccountData {
  brandId?: string | null;
  meta_account_id?: string | null;
  ig_user_id: string;
  username?: string | null;
  display_name?: string | null;
  profile_picture_url?: string | null;
  access_token: string;
  scope?: string | null;
  source?: string | null;
  expires_at?: Date | null;
}

export class InstagramAccountRepository {
  static async upsert(data: InstagramAccountData) {
    const id = crypto.randomUUID();
    return prisma.$executeRaw`
      INSERT INTO "instagram_accounts" (
        "id", "brandId", "meta_account_id", "ig_user_id", "username", "display_name",
        "profile_picture_url", "access_token", "scope", "source", "expires_at", "updated_at"
      ) VALUES (
        ${id}, ${data.brandId ?? null}, ${data.meta_account_id ?? null}, ${data.ig_user_id},
        ${data.username ?? null}, ${data.display_name ?? null}, ${data.profile_picture_url ?? null},
        ${data.access_token}, ${data.scope ?? null}, ${data.source ?? 'meta'}, ${data.expires_at ?? null}, NOW()
      )
      ON CONFLICT ("ig_user_id") DO UPDATE SET
        "brandId" = EXCLUDED."brandId",
        "meta_account_id" = EXCLUDED."meta_account_id",
        "username" = EXCLUDED."username",
        "display_name" = EXCLUDED."display_name",
        "profile_picture_url" = EXCLUDED."profile_picture_url",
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
      ? Prisma.sql`WHERE ia."brandId" = ${filters.brandId}`
      : Prisma.empty;

    return prisma.$queryRaw<any[]>`
      SELECT
        ia.*,
        ma."page_id",
        ma."page_name",
        b.id AS brand_id,
        b.name AS brand_name,
        b.slug AS brand_slug,
        b.agency AS brand_agency
      FROM "instagram_accounts" ia
      LEFT JOIN "meta_accounts" ma ON ma.id = ia."meta_account_id"
      LEFT JOIN "brands" b ON b.id = ia."brandId"
      ${brandFilter}
      ORDER BY b.name ASC NULLS LAST, ia."display_name" ASC NULLS LAST, ia."username" ASC NULLS LAST
    `;
  }

  static async findByBrand(brandId: string) {
    return this.findAll({ brandId });
  }

  static async updateLastSynced(id: string) {
    return prisma.$executeRaw`
      UPDATE "instagram_accounts"
      SET "last_synced_at" = NOW(), "updated_at" = NOW()
      WHERE "id" = ${id}
    `;
  }
}
