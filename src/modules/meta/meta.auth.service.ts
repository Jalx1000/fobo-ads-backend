import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetaAccountRepository } from './meta.account.repository';
import { SocialAccountRepository } from '../accounts/accounts.repository';
import { MetaSdkService, MetaSdkAdAccount } from './meta.sdk';

const GRAPH_BASE = `https://graph.facebook.com/${config.META_API_VERSION}`;

// Long-lived tokens duran ~60 días. Renovamos si quedan menos de 7.
const REFRESH_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

// Sesiones pendientes de confirmación de páginas (en memoria, TTL 15 min)
export interface PendingPageSession {
  brandId: string;
  adAccountId?: string;
  adAccounts: MetaSdkAdAccount[];
  tokenExpiresAt: Date;
  pages: Array<{
    id: string;
    name: string;
    access_token: string;
    ig_account_id?: string;
    ig_username?: string;
  }>;
  createdAt: number;
}
const SESSION_TTL_MS = 15 * 60 * 1000;
const pendingPageSessions = new Map<string, PendingPageSession>();

export class MetaAuthService {
  private assertCredentials(): void {
    if (!config.META_APP_ID || !config.META_APP_SECRET) {
      throw new Error('Faltan META_APP_ID o META_APP_SECRET en las variables de entorno');
    }
  }

  buildAuthorizeUrl(brandId: string, state: string): string {
    this.assertCredentials();
    const scopes = [
      'pages_show_list',          // listar páginas administradas
      'pages_read_engagement',    // leer engagement de páginas e IG vinculado
      'pages_manage_metadata',    // metadata de páginas
      'read_insights',            // insights de páginas e IG Business
      'ads_read',                 // métricas de anuncios
      'business_management',      // acceso al Business Manager
    ].join(',');

    const params = new URLSearchParams({
      client_id: config.META_APP_ID!,
      redirect_uri: config.META_REDIRECT_URI,
      scope: scopes,
      response_type: 'code',
      state,
    });

    return `https://www.facebook.com/${config.META_API_VERSION}/dialog/oauth?${params.toString()}`;
  }

  /**
   * Intercambia el code por tokens, obtiene la lista de páginas y
   * crea una sesión pendiente de confirmación. NO guarda nada en DB todavía.
   * El usuario debe elegir qué páginas pertenecen a la marca.
   * Devuelve el sessionId para el redirect al frontend.
   */
  async handleCallback(code: string, brandId: string): Promise<string> {
    this.assertCredentials();

    // 1. Short-lived user token
    const shortRes = await axios.get(`${GRAPH_BASE}/oauth/access_token`, {
      params: {
        client_id: config.META_APP_ID,
        client_secret: config.META_APP_SECRET,
        redirect_uri: config.META_REDIRECT_URI,
        code,
      },
    });
    const shortToken: string = shortRes.data.access_token;

    // 2. Long-lived user token (~60 días)
    const longRes = await axios.get(`${GRAPH_BASE}/oauth/access_token`, {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: config.META_APP_ID,
        client_secret: config.META_APP_SECRET,
        fb_exchange_token: shortToken,
      },
    });
    const longToken: string = longRes.data.access_token;
    const expiresInSec: number = longRes.data.expires_in || 5184000;
    const tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000);

    // 3. Obtener TODAS las páginas y ad accounts del usuario con SDK oficial
    const sdk = new MetaSdkService(longToken);
    const [rawPages, adAccounts] = await Promise.all([
      sdk.getUserPages(),
      sdk.getUserAdAccounts().catch(() => []),
    ]);

    if (!rawPages.length) {
      logger.warn(`MetaAuth: usuario no administra ninguna página (brandId=${brandId})`);
    }

    // 4. Detectar ad_account. Si solo hay una, la preasignamos; si hay varias, se elige en /cuentas.
    const adAccountId = await this.findAdAccountForBrand(longToken, brandId).catch(() => undefined)
      || (adAccounts.length === 1 ? adAccounts[0].id : undefined);

    // 5. Guardar sesión pendiente en memoria — el usuario elegirá qué páginas confirmar
    const sessionId = require('crypto').randomBytes(16).toString('hex');
    pendingPageSessions.set(sessionId, {
      brandId,
      adAccountId,
      adAccounts,
      tokenExpiresAt,
      pages: rawPages.map((p: any) => ({
        id:            p.id,
        name:          p.name,
        access_token:  p.access_token,
        ig_account_id: p.instagram_business_account?.id,
        ig_username:   p.instagram_business_account?.username,
      })),
      createdAt: Date.now(),
    });

    // Limpiar sesiones viejas
    for (const [key, val] of pendingPageSessions.entries()) {
      if (Date.now() - val.createdAt > SESSION_TTL_MS) pendingPageSessions.delete(key);
    }

    logger.info(`MetaAuth: ${rawPages.length} páginas disponibles para brandId=${brandId}, sesión ${sessionId}`);
    return sessionId;
  }

  /**
   * Recibe el access token del JS SDK (popup), lo extiende a long-lived,
   * obtiene páginas y crea sesión pendiente. Mismo resultado que handleCallback.
   */
  async handleSdkToken(accessToken: string, brandId: string | null): Promise<string> {
    this.assertCredentials();

    // Extender a long-lived token
    const longRes = await axios.get(`${GRAPH_BASE}/oauth/access_token`, {
      params: {
        grant_type:       'fb_exchange_token',
        client_id:        config.META_APP_ID,
        client_secret:    config.META_APP_SECRET,
        fb_exchange_token: accessToken,
      },
    });
    const longToken: string   = longRes.data.access_token;
    const expiresInSec: number = longRes.data.expires_in || 5184000;
    const tokenExpiresAt       = new Date(Date.now() + expiresInSec * 1000);

    const sdk = new MetaSdkService(longToken);
    const [rawPages, adAccounts] = await Promise.all([
      sdk.getUserPages(),
      sdk.getUserAdAccounts().catch(() => []),
    ]);

    const adAccountId = brandId
      ? await this.findAdAccountForBrand(longToken, brandId).catch(() => undefined)
        || (adAccounts.length === 1 ? adAccounts[0].id : undefined)
      : (adAccounts.length === 1 ? adAccounts[0].id : undefined);

    const sessionId = require('crypto').randomBytes(16).toString('hex');
    pendingPageSessions.set(sessionId, {
      brandId: brandId ?? '',
      adAccountId,
      adAccounts,
      tokenExpiresAt,
      pages: rawPages.map((p: any) => ({
        id:            p.id,
        name:          p.name,
        access_token:  p.access_token,
        ig_account_id: p.instagram_business_account?.id,
        ig_username:   p.instagram_business_account?.username,
      })),
      createdAt: Date.now(),
    });

    for (const [key, val] of pendingPageSessions.entries()) {
      if (Date.now() - val.createdAt > SESSION_TTL_MS) pendingPageSessions.delete(key);
    }

    logger.info(`MetaAuth SDK: ${rawPages.length} páginas para brand ${brandId}, sesión ${sessionId}`);
    return sessionId;
  }

  /** Devuelve las páginas de una sesión pendiente para mostrarlas en el picker. */
  getPendingSession(sessionId: string): PendingPageSession | undefined {
    const session = pendingPageSessions.get(sessionId);
    if (!session) return undefined;
    if (Date.now() - session.createdAt > SESSION_TTL_MS) {
      pendingPageSessions.delete(sessionId);
      return undefined;
    }
    return session;
  }

  /**
   * Confirma las páginas seleccionadas por el usuario y las guarda en MetaAccount.
   * Elimina primero las cuentas previas de esa marca para evitar páginas huérfanas.
   */
  async confirmPages(sessionId: string, selectedPageIds: string[]): Promise<void> {
    const session = this.getPendingSession(sessionId);
    if (!session) throw new Error('Sesión expirada o inválida. Vuelve a conectar la cuenta.');
    if (!selectedPageIds.length) throw new Error('Debes seleccionar al menos una página.');

    const chosenPages = session.pages.filter(p => selectedPageIds.includes(p.id));
    if (!chosenPages.length) throw new Error('Ninguna página seleccionada es válida.');

    const hasBrand = !!session.brandId;

    if (hasBrand) {
      // Con marca → guardar en MetaAccount (flujo desde /marcas)
      const existing = await MetaAccountRepository.findByBrand(session.brandId);
      for (const acc of existing) {
        await MetaAccountRepository.delete(acc.id);
      }
      for (const page of chosenPages) {
        await MetaAccountRepository.upsert({
          brandId:               session.brandId,
          page_id:               page.id,
          page_name:             page.name,
          page_token:            page.access_token,
          page_token_expires_at: session.tokenExpiresAt,
          ig_account_id:         page.ig_account_id,
          ig_username:           page.ig_username,
          ad_account_id:         session.adAccountId,
          scope: 'oauth',
        });
        await SocialAccountRepository.upsert({
          brandId:         session.brandId,
          network:         'facebook',
          external_id:     page.id,
          display_name:    page.name,
          access_token:    page.access_token,
          expires_at:      session.tokenExpiresAt,
          source:          'oauth',
          ad_account_id:   session.adAccountId,
          ad_account_name: session.adAccounts.find(account => account.id === session.adAccountId)?.name,
        });
        if (page.ig_account_id) {
          const fbAcc = await SocialAccountRepository.findByNetworkAndExternalId('facebook', page.id);
          await SocialAccountRepository.upsert({
            brandId:           session.brandId,
            network:           'instagram',
            external_id:       page.ig_account_id,
            display_name:      page.ig_username ? `@${page.ig_username}` : page.ig_account_id,
            username:          page.ig_username,
            access_token:      page.access_token,
            expires_at:        session.tokenExpiresAt,
            source:            'oauth',
            parent_account_id: fbAcc?.id,
          });
        }
        logger.info(`MetaAuth: página confirmada (MetaAccount) → ${page.name} para brand ${session.brandId}`);
      }
    } else {
      // Sin marca → guardar en SocialAccount (flujo desde /cuentas)
      for (const page of chosenPages) {
        await SocialAccountRepository.upsert({
          network:      'facebook',
          external_id:  page.id,
          display_name: page.name,
          access_token: page.access_token,
          expires_at:   session.tokenExpiresAt,
          source:       'oauth',
          ad_account_id: session.adAccountId,
          ad_account_name: session.adAccounts.find(account => account.id === session.adAccountId)?.name,
        });
        // Instagram vinculado
        if (page.ig_account_id) {
          const fbAcc = await SocialAccountRepository.findByNetworkAndExternalId('facebook', page.id);
          await SocialAccountRepository.upsert({
            network:           'instagram',
            external_id:       page.ig_account_id,
            display_name:      page.ig_username ? `@${page.ig_username}` : page.ig_account_id,
            username:          page.ig_username,
            access_token:      page.access_token,
            expires_at:        session.tokenExpiresAt,
            source:            'oauth',
            parent_account_id: fbAcc?.id,
          });
        }
        logger.info(`MetaAuth: página confirmada (SocialAccount) → ${page.name}`);
      }
    }

    pendingPageSessions.delete(sessionId);
  }

  /**
   * Devuelve el page_token válido. Si está por expirar lo renueva automáticamente.
   */
  async getValidPageToken(pageId: string): Promise<string> {
    const account = await MetaAccountRepository.findByPageId(pageId);
    if (!account) throw new Error(`No hay MetaAccount para page_id=${pageId}`);

    if (account.page_token_expires_at) {
      const remainingMs = account.page_token_expires_at.getTime() - Date.now();
      if (remainingMs < REFRESH_THRESHOLD_MS) {
        return this.refreshPageToken(pageId, account.page_token);
      }
    }

    return account.page_token;
  }

  /**
   * Renueva un page token intercambiándolo por uno long-lived nuevo.
   */
  async refreshPageToken(pageId: string, currentToken: string): Promise<string> {
    this.assertCredentials();
    try {
      const res = await axios.get(`${GRAPH_BASE}/oauth/access_token`, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: config.META_APP_ID,
          client_secret: config.META_APP_SECRET,
          fb_exchange_token: currentToken,
        },
      });
      const newToken: string = res.data.access_token;
      const expiresIn: number = res.data.expires_in || 5184000;
      const expiresAt = new Date(Date.now() + expiresIn * 1000);

      await MetaAccountRepository.updateToken(pageId, newToken, expiresAt);
      logger.info(`MetaAuth: token renovado para page_id=${pageId}`);
      return newToken;
    } catch (e: any) {
      logger.error(`MetaAuth: fallo al renovar token para page_id=${pageId}: ${e.message}`);
      throw new Error(`Token expirado para page_id=${pageId}. El cliente debe reconectar su cuenta.`);
    }
  }

  /**
   * Busca el ad_account_id asociado a una marca via Business Manager.
   * Solo funciona si el BM está configurado y el usuario tiene acceso.
   */
  private async findAdAccountForBrand(userToken: string, _brandId: string): Promise<string | undefined> {
    if (!config.META_BUSINESS_MANAGER_ID) return undefined;
    const accounts = await new MetaSdkService(userToken).getBusinessAdAccounts(config.META_BUSINESS_MANAGER_ID);
    // Por ahora solo se autoasigna si el BM expone una única cuenta. Si hay varias, se elige en /cuentas.
    return accounts.length === 1 ? accounts[0].id : undefined;
  }
}
