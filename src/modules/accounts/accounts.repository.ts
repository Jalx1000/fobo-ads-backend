import { prisma } from '../../core/database/prisma.service';

export interface CreateSocialAccountData {
  brandId?: string;
  network: string;
  external_id: string;
  display_name?: string;
  username?: string;
  avatar_url?: string;
  parent_account_id?: string;
  ad_account_id?: string;
  ad_account_name?: string;
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  scope?: string;
  expires_at?: Date;
  refresh_expires_at?: Date;
  source?: string;
}

export class SocialAccountRepository {
  static async findAll(filters?: { network?: string; brandId?: string }) {
    return prisma.socialAccount.findMany({
      where: {
        ...(filters?.network ? { network: filters.network } : {}),
        ...(filters?.brandId ? { brandId: filters.brandId } : {}),
      },
      include: { brand: { select: { id: true, name: true, slug: true, agency: true } } },
      orderBy: [{ network: 'asc' }, { display_name: 'asc' }],
    });
  }

  static async findById(id: string) {
    return prisma.socialAccount.findUnique({ where: { id } });
  }

  static async findByNetworkAndExternalId(network: string, external_id: string) {
    return prisma.socialAccount.findUnique({
      where: { network_external_id: { network, external_id } },
    });
  }

  static async findByBrand(brandId: string) {
    return prisma.socialAccount.findMany({ where: { brandId } });
  }

  static async upsert(data: CreateSocialAccountData) {
    const { network, external_id, ...rest } = data;
    return prisma.socialAccount.upsert({
      where: { network_external_id: { network, external_id } },
      create: { network, external_id, ...rest },
      update: rest,
    });
  }

  static async assign(id: string, brandId: string) {
    return prisma.socialAccount.update({ where: { id }, data: { brandId } });
  }

  static async unassign(id: string) {
    return prisma.socialAccount.update({ where: { id }, data: { brandId: null } });
  }

  static async updateAdAccount(id: string, data: { ad_account_id?: string | null; ad_account_name?: string | null }) {
    return prisma.socialAccount.update({
      where: { id },
      data: {
        ad_account_id: data.ad_account_id,
        ad_account_name: data.ad_account_name,
      },
    });
  }

  static async updateToken(id: string, data: {
    access_token?: string;
    refresh_token?: string;
    expires_at?: Date;
    refresh_expires_at?: Date;
    needs_reconnect?: boolean;
  }) {
    return prisma.socialAccount.update({ where: { id }, data: { ...data, updated_at: new Date() } });
  }

  static async markNeedsReconnect(id: string) {
    return prisma.socialAccount.update({ where: { id }, data: { needs_reconnect: true } });
  }

  static async updateLastSynced(id: string) {
    return prisma.socialAccount.update({ where: { id }, data: { last_synced_at: new Date() } });
  }

  static async delete(id: string) {
    return prisma.socialAccount.delete({ where: { id } });
  }

  static async findExpiringSoon(days: number) {
    const cutoff = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return prisma.socialAccount.findMany({
      where: {
        expires_at: { not: null, lte: cutoff },
        needs_reconnect: false,
        sync_enabled: true,
      },
    });
  }

  static async getAllBrands() {
    return prisma.brand.findMany({
      where: { active: true },
      select: { id: true, name: true, slug: true, agency: true },
      orderBy: [{ agency: 'asc' }, { name: 'asc' }],
    });
  }
}
