import { prisma } from '../../core/database/prisma.service';

export interface MetaAccountData {
  brandId: string;
  page_id: string;
  page_name?: string;
  page_token: string;
  page_token_expires_at?: Date;
  ig_account_id?: string;
  ig_username?: string;
  ad_account_id?: string;
  scope?: string;
}

export class MetaAccountRepository {
  static async findAll(filters?: { brandId?: string }) {
    return prisma.metaAccount.findMany({
      where: {
        ...(filters?.brandId ? { brandId: filters.brandId } : {}),
      },
      include: { brand: { select: { id: true, name: true, slug: true, agency: true } } },
      orderBy: [{ brand: { name: 'asc' } }, { page_name: 'asc' }],
    });
  }

  static async findByBrand(brandId: string) {
    return prisma.metaAccount.findMany({ where: { brandId } });
  }

  static async findByPageId(page_id: string) {
    return prisma.metaAccount.findUnique({ where: { page_id } });
  }

  static async upsert(data: MetaAccountData) {
    return prisma.metaAccount.upsert({
      where: { page_id: data.page_id },
      create: data,
      update: {
        page_name: data.page_name,
        page_token: data.page_token,
        page_token_expires_at: data.page_token_expires_at,
        ig_account_id: data.ig_account_id,
        ig_username: data.ig_username,
        ad_account_id: data.ad_account_id,
        scope: data.scope,
      },
    });
  }

  static async updateLastSynced(id: string) {
    return prisma.metaAccount.update({
      where: { id },
      data: { last_synced_at: new Date() },
    });
  }

  static async updateToken(page_id: string, page_token: string, expires_at?: Date) {
    return prisma.metaAccount.update({
      where: { page_id },
      data: { page_token, page_token_expires_at: expires_at },
    });
  }

  static async delete(id: string) {
    return prisma.metaAccount.delete({ where: { id } });
  }

  static async listAll() {
    return prisma.metaAccount.findMany({
      include: { brand: { select: { name: true, slug: true } } },
      orderBy: { brand: { name: 'asc' } },
    });
  }
}
