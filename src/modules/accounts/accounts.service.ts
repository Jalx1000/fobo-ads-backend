import axios from 'axios';
import { Prisma } from '@prisma/client';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { SocialAccountRepository } from './accounts.repository';
import { tokenService } from '../../core/services/token.service';
import { prisma } from '../../core/database/prisma.service';

const GRAPH_BASE = `https://graph.facebook.com/${config.META_API_VERSION}`;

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
  async getAll(filters?: { network?: string; brandId?: string }) {
    // SocialAccounts (Meta / BM)
    const social = await SocialAccountRepository.findAll(filters);
    const socialFormatted = social.map(acc => ({
      ...acc,
      token_status: calcTokenStatus(acc),
    }));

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

    return [...socialFormatted, ...tiktokFormatted, ...tiktokAdsFormatted];
  }

  /**
   * Auto-discovery desde el Business Manager usando el System User token.
   * Crea/actualiza SocialAccounts sin brandId para cada página encontrada.
   */
  async discover(): Promise<{ created: number; updated: number; pages: any[] }> {
    const token = config.META_SYSTEM_USER_TOKEN || config.META_ACCESS_TOKEN;
    const bmId  = config.META_BUSINESS_MANAGER_ID;
    if (!token) throw new Error('META_SYSTEM_USER_TOKEN no configurado');
    if (!bmId)  throw new Error('META_BUSINESS_MANAGER_ID no configurado');

    const params = {
      access_token: token,
      fields: 'id,name,access_token,instagram_business_account{id,username,profile_picture_url,followers_count}',
      limit: 200,
    };

    // Obtener páginas propias y de clientes del BM
    const [ownedRes, clientRes, ownedAdsRes, clientAdsRes] = await Promise.all([
      axios.get(`${GRAPH_BASE}/${bmId}/owned_pages`, { params }).catch(() => ({ data: { data: [] } })),
      axios.get(`${GRAPH_BASE}/${bmId}/client_pages`, { params }).catch(() => ({ data: { data: [] } })),
      axios.get(`${GRAPH_BASE}/${bmId}/owned_ad_accounts`, { params: { access_token: token, fields: 'id,name,account_id', limit: 200 } }).catch(() => ({ data: { data: [] } })),
      axios.get(`${GRAPH_BASE}/${bmId}/client_ad_accounts`, { params: { access_token: token, fields: 'id,name,account_id', limit: 200 } }).catch(() => ({ data: { data: [] } })),
    ]);

    const rawPages = [
      ...(ownedRes.data.data || []),
      ...(clientRes.data.data || []),
    ];
    const adAccounts = [
      ...(ownedAdsRes.data.data || []),
      ...(clientAdsRes.data.data || []),
    ];

    // Eliminar duplicados de páginas
    const seen = new Set<string>();
    const pages = rawPages.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true; });

    let created = 0;
    let updated = 0;

    for (const page of pages) {
      const existing = await SocialAccountRepository.findByNetworkAndExternalId('facebook', page.id);
      const pageToken = page.access_token || token;

      await SocialAccountRepository.upsert({
        network:      'facebook',
        external_id:  page.id,
        display_name: page.name,
        access_token: pageToken,
        expires_at:   undefined, // System user token no expira
        source:       'bm_system_user',
        brandId:      existing?.brandId ?? undefined,
      });

      // Instagram vinculado
      const ig = page.instagram_business_account;
      if (ig) {
        const fbAccount = await SocialAccountRepository.findByNetworkAndExternalId('facebook', page.id);
        await SocialAccountRepository.upsert({
          network:           'instagram',
          external_id:       ig.id,
          display_name:      ig.username ? `@${ig.username}` : ig.id,
          username:          ig.username,
          avatar_url:        ig.profile_picture_url,
          access_token:      pageToken,
          expires_at:        undefined,
          source:            'bm_system_user',
          parent_account_id: fbAccount?.id,
          brandId:           existing?.brandId ?? undefined,
        });
      }

      existing ? updated++ : created++;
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
    return SocialAccountRepository.unassign(id);
  }

  async refreshToken(id: string) {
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
}
