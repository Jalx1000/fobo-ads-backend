import { Prisma } from '@prisma/client';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { SocialAccountRepository } from './accounts.repository';
import { tokenService } from '../../core/services/token.service';
import { prisma } from '../../core/database/prisma.service';
import { MetaAccountRepository } from '../meta/meta.account.repository';
import { MetaSdkService, MetaSdkAdAccount } from '../meta/meta.sdk';
import { MetaBrandResolver } from '../meta/meta.brand-resolver';
import { MetaAuthService } from '../meta/meta.auth.service';
import { InstagramAccountRepository } from '../meta/instagram-account.repository';
import { MetaAdAccountRepository } from '../meta/meta-ad-account.repository';

function calcTokenStatus(acc: any): string {
  if (!acc.expires_at) return 'no_expiry';
  if (acc.needs_reconnect) return 'expired';
  const ms = new Date(acc.expires_at).getTime() - Date.now();
  if (ms <= 0) return 'expired';
  if (ms < 7 * 24 * 60 * 60 * 1000) return 'expiring_soon';
  return 'valid';
}

function isMissingTiktokBusinessTable(error: any): boolean {
  return error?.code === 'P2010' && String(error?.meta?.message || error?.message || '').includes('tiktok_business_accounts');
}

export class AccountsService {
  private get metaToken(): string | undefined {
    return config.META_SYSTEM_USER_TOKEN || config.META_ACCESS_TOKEN;
  }

  async getAll(filters?: { network?: string; brandId?: string }) {
    const metaFormatted = !filters?.network || ['facebook', 'instagram', 'meta_ads'].includes(filters.network)
      ? await this.getMetaAccountsForDashboard(filters)
      : [];

    // SocialAccounts queda fuera de Meta. Meta se maneja solo desde meta_accounts.
    const social = await SocialAccountRepository.findAll(filters);
    const socialFormatted = social.map(acc => ({
      ...acc,
      token_status: calcTokenStatus(acc),
    })).filter(acc => !['facebook', 'instagram'].includes(acc.network));

    // TikTok accounts (tabla legacy TiktokAccount)
    let tiktokFormatted: any[] = [];
    if (!filters?.network || filters.network === 'tiktok') {
      const tiktokAccounts = await prisma.tiktokAccount.findMany({
        orderBy: { display_name: 'asc' },
      });
      // Cargar marcas para intentar mapear client → brandId
      const brands = await prisma.brand.findMany({ select: { id: true, name: true, slug: true, agency: true } });

      tiktokFormatted = tiktokAccounts.map(t => {
        const matchedBrand = t.client
          ? brands.find(b => b.name === t.client || b.slug === t.client)
          : null;
        const acc = {
          id:                t.open_id,
          brandId:           matchedBrand?.id ?? null,
          network:           'tiktok',
          external_id:       t.open_id,
          display_name:      t.display_name || t.open_id,
          username:          t.display_name || undefined,
          avatar_url:        t.avatar_url || null,
          parent_account_id: null,
          ad_account_id:     null,
          ad_account_name:   null,
          access_token:      t.access_token,
          refresh_token:     t.refresh_token,
          token_type:        t.token_type,
          scope:             t.scope,
          expires_at:        t.expires_at,
          refresh_expires_at: t.refresh_expires_at,
          source:            'oauth',
          needs_reconnect:   false,
          sync_enabled:      true,
          last_synced_at:    null,
          connected_at:      t.createdAt,
          updated_at:        t.updatedAt,
          brand:             matchedBrand ?? null,
          // Estadísticas extra de TikTok
          follower_count:    t.follower_count,
          video_count:       t.video_count,
          _isTiktokLegacy:   true, // flag para diferenciar en el frontend
        };
        return { ...acc, token_status: calcTokenStatus(acc) };
      });
    }

    // TikTok Ads Business accounts (tabla dedicada)
    let tiktokAdsFormatted: any[] = [];
    if (!filters?.network || filters.network === 'tiktok_ads') {
      const brandFilter = filters?.brandId
        ? Prisma.sql`WHERE tba."brandId" = ${filters.brandId}`
        : Prisma.empty;
      let tiktokAdsAccounts: any[] = [];
      try {
        tiktokAdsAccounts = await prisma.$queryRaw<any[]>`
          SELECT
            tba.*,
            b.id AS brand_id,
            b.name AS brand_name,
            b.slug AS brand_slug,
            b.agency AS brand_agency
          FROM "tiktok_business_accounts" tba
          LEFT JOIN "brands" b ON b.id = tba."brandId"
          ${brandFilter}
          ORDER BY b.name ASC NULLS LAST, tba."advertiser_name" ASC
        `;
      } catch (error: any) {
        if (!isMissingTiktokBusinessTable(error)) throw error;
        logger.warn('Tabla tiktok_business_accounts no existe. Ejecuta npx prisma migrate deploy.');
      }

      tiktokAdsFormatted = tiktokAdsAccounts.map(acc => ({
        id: acc.id,
        brandId: acc.brandId,
        network: 'tiktok_ads',
        external_id: acc.advertiser_id,
        display_name: acc.advertiser_name || acc.advertiser_id,
        username: undefined,
        avatar_url: null,
        parent_account_id: null,
        ad_account_id: acc.advertiser_id,
        ad_account_name: acc.advertiser_name || acc.advertiser_id,
        access_token: acc.access_token,
        refresh_token: acc.refresh_token,
        token_type: acc.token_type,
        scope: acc.scope,
        expires_at: acc.expires_at,
        refresh_expires_at: acc.refresh_expires_at,
        source: 'tiktok_business_oauth',
        needs_reconnect: acc.needs_reconnect,
        sync_enabled: acc.sync_enabled,
        last_synced_at: acc.last_synced_at,
        connected_at: acc.connected_at,
        updated_at: acc.updated_at,
        brand: acc.brand_id ? {
          id: acc.brand_id,
          name: acc.brand_name,
          slug: acc.brand_slug,
          agency: acc.brand_agency,
        } : null,
        token_status: calcTokenStatus(acc),
      }));
    }

    return [...metaFormatted, ...socialFormatted, ...tiktokFormatted, ...tiktokAdsFormatted];
  }

  async getMetaAdAccounts(): Promise<MetaSdkAdAccount[]> {
    if (!this.metaToken || !config.META_BUSINESS_MANAGER_ID) return [];
    return new MetaSdkService(this.metaToken).getBusinessAdAccounts(config.META_BUSINESS_MANAGER_ID);
  }

  /**
   * Auto-discovery desde el Business Manager usando el System User token.
   * Crea/actualiza MetaAccount para páginas y ad accounts disponibles.
   */
  async discover(): Promise<{ created: number; updated: number; pages: any[] }> {
    const token = config.META_SYSTEM_USER_TOKEN || config.META_ACCESS_TOKEN;
    const bmId  = config.META_BUSINESS_MANAGER_ID;
    if (!token) throw new Error('META_SYSTEM_USER_TOKEN no configurado');
    if (!bmId)  throw new Error('META_BUSINESS_MANAGER_ID no configurado');

    const sdk = new MetaSdkService(token);
    const [pages, adAccounts] = await Promise.all([
      sdk.getBusinessPages(bmId),
      sdk.getBusinessAdAccounts(bmId),
    ]);

    let created = 0;
    let updated = 0;
    const usedAdAccounts = new Set<string>();

    for (const page of pages) {
      const pageToken = page.access_token || token;
      const adAccount = this.matchAdAccount(page.name || page.id, adAccounts) || (
        adAccounts.length === 1 ? adAccounts[0] : undefined
      );
      const existing = await MetaAccountRepository.findByPageId(page.id);
      const finalAdAccountId = existing?.ad_account_id || adAccount?.id;
      if (finalAdAccountId) usedAdAccounts.add(finalAdAccountId);
      const brand = await MetaBrandResolver.ensureBrand(page.name || page.id);

      await MetaAccountRepository.upsert({
        brandId: existing?.brandId || brand.id,
        page_id: page.id,
        page_name: page.name || page.id,
        page_token: pageToken,
        ig_account_id: page.instagram_business_account?.id,
        ig_username: page.instagram_business_account?.username,
        ad_account_id: finalAdAccountId,
        scope: 'bm_system_user',
      });

      const savedPage = await MetaAccountRepository.findByPageId(page.id);
      if (page.instagram_business_account?.id && savedPage) {
        await InstagramAccountRepository.upsert({
          brandId: savedPage.brandId,
          meta_account_id: savedPage.id,
          ig_user_id: page.instagram_business_account.id,
          username: page.instagram_business_account.username,
          display_name: page.instagram_business_account.username
            ? `@${page.instagram_business_account.username}`
            : page.instagram_business_account.id,
          profile_picture_url: page.instagram_business_account.profile_picture_url,
          access_token: pageToken,
          scope: 'bm_system_user',
          source: 'bm_system_user',
        });
      }

      if (adAccount && savedPage) {
        await MetaAdAccountRepository.upsert({
          brandId: savedPage.brandId,
          meta_account_id: savedPage.id,
          ad_account_id: adAccount.id,
          name: adAccount.name || adAccount.id,
          account_id: adAccount.account_id,
          access_token: token,
          scope: 'bm_system_user',
          source: 'bm_system_user',
        });
      }

      existing ? updated++ : created++;
    }

    for (const adAccount of adAccounts) {
      if (usedAdAccounts.has(adAccount.id)) continue;
      const brand = await MetaBrandResolver.ensureBrand(adAccount.name || adAccount.id);
      await MetaAdAccountRepository.upsert({
        brandId: brand.id,
        ad_account_id: adAccount.id,
        name: adAccount.name || adAccount.id,
        account_id: adAccount.account_id,
        access_token: token,
        scope: 'bm_system_user_ad_account',
        source: 'bm_system_user',
      });
      created++;
    }

    logger.info(`BM Discovery: ${created} creadas, ${updated} actualizadas, ${adAccounts.length} ad accounts`);
    return { created, updated, pages };
  }

  async assign(id: string, brandId: string) {
    const tiktokBusinessAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "tiktok_business_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (tiktokBusinessAccount.length > 0) {
      return prisma.$executeRaw`
        UPDATE "tiktok_business_accounts"
        SET "brandId" = ${brandId}, "updated_at" = NOW()
        WHERE id = ${id}
      `;
    }
    const metaAdAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "meta_ad_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (metaAdAccount.length > 0) {
      return prisma.$executeRaw`
        UPDATE "meta_ad_accounts"
        SET "brandId" = ${brandId}, "updated_at" = NOW()
        WHERE id = ${id}
      `;
    }
    const instagramAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "instagram_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (instagramAccount.length > 0) {
      return prisma.$executeRaw`
        UPDATE "instagram_accounts"
        SET "brandId" = ${brandId}, "updated_at" = NOW()
        WHERE id = ${id}
      `;
    }
    return SocialAccountRepository.assign(id, brandId);
  }

  async unassign(id: string) {
    const tiktokBusinessAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "tiktok_business_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (tiktokBusinessAccount.length > 0) {
      return prisma.$executeRaw`
        UPDATE "tiktok_business_accounts"
        SET "brandId" = NULL, "updated_at" = NOW()
        WHERE id = ${id}
      `;
    }
    const metaAdAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "meta_ad_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (metaAdAccount.length > 0) {
      return prisma.$executeRaw`
        UPDATE "meta_ad_accounts"
        SET "brandId" = NULL, "updated_at" = NOW()
        WHERE id = ${id}
      `;
    }
    const instagramAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "instagram_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (instagramAccount.length > 0) {
      return prisma.$executeRaw`
        UPDATE "instagram_accounts"
        SET "brandId" = NULL, "updated_at" = NOW()
        WHERE id = ${id}
      `;
    }
    return SocialAccountRepository.unassign(id);
  }

  async refreshToken(id: string) {
    const metaAccount = await MetaAccountRepository.findByPageId(id);
    if (metaAccount) {
      const token = await new MetaAuthService().getValidPageToken(metaAccount.page_id);
      return { token_status: 'valid', expires_at: metaAccount.page_token_expires_at, token };
    }
    await tokenService.forceRefresh(id);
    const acc = await SocialAccountRepository.findById(id);
    return { token_status: calcTokenStatus(acc), expires_at: acc?.expires_at };
  }

  async delete(id: string) {
    const tiktokBusinessAccount = await prisma.$queryRaw<any[]>`
      SELECT id FROM "tiktok_business_accounts" WHERE id = ${id} LIMIT 1
    `;
    if (tiktokBusinessAccount.length > 0) {
      return prisma.$executeRaw`
        DELETE FROM "tiktok_business_accounts"
        WHERE id = ${id}
      `;
    }

    // TikTok Login Kit accounts use open_id as id (not a SocialAccount UUID)
    const tiktokAccount = await prisma.tiktokAccount.findUnique({ where: { open_id: id } });
    if (tiktokAccount) {
      return prisma.tiktokAccount.delete({ where: { open_id: id } });
    }

    const metaAccount = await MetaAccountRepository.findByPageId(id);
    if (metaAccount) return MetaAccountRepository.delete(metaAccount.id);

    // Eliminar también los hijos (Instagram vinculado al Facebook)
    await SocialAccountRepository.findAll().then(async (all) => {
      const children = all.filter(a => a.parent_account_id === id);
      for (const child of children) {
        await SocialAccountRepository.delete(child.id);
      }
    });
    return SocialAccountRepository.delete(id);
  }

  async getAllBrands() {
    return SocialAccountRepository.getAllBrands();
  }

  /** Cron: renovar todos los tokens próximos a expirar */
  async cronRefreshTokens() {
    const expiring = await SocialAccountRepository.findExpiringSoon(7);
    const results: any[] = [];
    for (const acc of expiring) {
      try {
        await tokenService.forceRefresh(acc.id);
        results.push({ id: acc.id, name: acc.display_name, status: 'renewed' });
      } catch (e: any) {
        results.push({ id: acc.id, name: acc.display_name, status: 'failed', error: e.message });
      }
    }
    return results;
  }

  private async getMetaAccountsForDashboard(filters?: { network?: string; brandId?: string }) {
    const [rows, igRows, adRows] = await Promise.all([
      MetaAccountRepository.findAll({ brandId: filters?.brandId }),
      InstagramAccountRepository.findAll({ brandId: filters?.brandId }),
      MetaAdAccountRepository.findAll({ brandId: filters?.brandId }),
    ]);
    const adByMetaAccount = new Map(adRows.map((ad: any) => [ad.meta_account_id, ad]));
    const facebookRows = rows.map((acc: any) => {
      const adAccount = adByMetaAccount.get(acc.id) as any;
      const facebook = {
        id: acc.page_id,
        brandId: acc.brandId,
        network: 'facebook',
        external_id: acc.page_id,
        display_name: acc.page_name || acc.page_id,
        username: undefined,
        avatar_url: null,
        parent_account_id: null,
        ad_account_id: adAccount?.ad_account_id || acc.ad_account_id,
        ad_account_name: adAccount?.name || acc.ad_account_id,
        access_token: acc.page_token,
        refresh_token: null,
        token_type: 'Bearer',
        scope: acc.scope,
        expires_at: acc.page_token_expires_at,
        refresh_expires_at: null,
        source: acc.scope || 'meta_accounts',
        needs_reconnect: false,
        sync_enabled: true,
        last_synced_at: acc.last_synced_at,
        connected_at: acc.connected_at,
        updated_at: acc.connected_at,
        brand: acc.brand,
        token_status: acc.page_token_expires_at ? calcTokenStatus({ expires_at: acc.page_token_expires_at }) : 'no_expiry',
      };
      return facebook;
    });
    const instagramRows = igRows.map((acc: any) => ({
      id: acc.id,
      brandId: acc.brandId,
      network: 'instagram',
      external_id: acc.ig_user_id,
      display_name: acc.display_name || (acc.username ? `@${acc.username}` : acc.ig_user_id),
      username: acc.username,
      avatar_url: acc.profile_picture_url,
      parent_account_id: acc.page_id || null,
      ad_account_id: null,
      ad_account_name: null,
      access_token: acc.access_token,
      refresh_token: null,
      token_type: 'Bearer',
      scope: acc.scope,
      expires_at: acc.expires_at,
      refresh_expires_at: null,
      source: acc.source || 'instagram_accounts',
      needs_reconnect: acc.needs_reconnect,
      sync_enabled: acc.sync_enabled,
      last_synced_at: acc.last_synced_at,
      connected_at: acc.connected_at,
      updated_at: acc.updated_at,
      brand: acc.brand_id ? {
        id: acc.brand_id,
        name: acc.brand_name,
        slug: acc.brand_slug,
        agency: acc.brand_agency,
      } : null,
      token_status: acc.expires_at ? calcTokenStatus({ expires_at: acc.expires_at, needs_reconnect: acc.needs_reconnect }) : 'no_expiry',
    }));
    const metaAdsRows = adRows.map((acc: any) => ({
      id: acc.id,
      brandId: acc.brandId,
      network: 'meta_ads',
      external_id: acc.ad_account_id,
      display_name: acc.name || acc.ad_account_id,
      username: undefined,
      avatar_url: null,
      parent_account_id: acc.page_id || null,
      ad_account_id: acc.ad_account_id,
      ad_account_name: acc.name || acc.ad_account_id,
      access_token: acc.access_token,
      refresh_token: null,
      token_type: 'Bearer',
      scope: acc.scope,
      expires_at: acc.expires_at,
      refresh_expires_at: null,
      source: acc.source || 'meta_ad_accounts',
      needs_reconnect: acc.needs_reconnect,
      sync_enabled: acc.sync_enabled,
      last_synced_at: acc.last_synced_at,
      connected_at: acc.connected_at,
      updated_at: acc.updated_at,
      brand: acc.brand_id ? {
        id: acc.brand_id,
        name: acc.brand_name,
        slug: acc.brand_slug,
        agency: acc.brand_agency,
      } : null,
      token_status: acc.expires_at ? calcTokenStatus({ expires_at: acc.expires_at, needs_reconnect: acc.needs_reconnect }) : 'no_expiry',
    }));

    if (filters?.network === 'instagram') return instagramRows;
    if (filters?.network === 'facebook') return facebookRows;
    if (filters?.network === 'meta_ads') return metaAdsRows;
    return [...facebookRows, ...instagramRows, ...metaAdsRows];
  }

  private matchAdAccount(pageName: string, adAccounts: MetaSdkAdAccount[]) {
    if (adAccounts.length === 1) return adAccounts[0];
    const normalize = (value?: string) => (value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const pageKey = normalize(pageName);
    return adAccounts.find((account) => {
      const accountKey = normalize(account.name || account.id);
      return accountKey === pageKey || accountKey.includes(pageKey) || pageKey.includes(accountKey);
    });
  }
}
