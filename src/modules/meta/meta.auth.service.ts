import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetaAccountRepository } from './meta.account.repository';
import { MetaSdkService, MetaSdkAdAccount } from './meta.sdk';
import { MetaBrandResolver } from './meta.brand-resolver';
import { InstagramAccountRepository } from './instagram-account.repository';
import { MetaAdAccountRepository } from './meta-ad-account.repository';

const GRAPH_BASE = `https://graph.facebook.com/${config.META_API_VERSION}`;

// Long-lived tokens duran ~60 días. Renovamos si quedan menos de 7.
const REFRESH_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

// Sesiones pendientes de confirmación de páginas (en memoria, TTL 15 min)
export interface PendingPageSession {
  brandId: string;
  adAccountId?: string;
  adAccounts: MetaSdkAdAccount[];
  userToken: string;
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
      'pages_read_user_content',  // leer publicaciones orgánicas de páginas
      'pages_manage_metadata',    // metadata de páginas
      'read_insights',            // insights de páginas e IG Business
      'instagram_basic',          // listar y leer media de IG Business/Creator
      'instagram_manage_insights',// insights de Instagram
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
      userToken: longToken,
      tokenExpiresAt,
      pages: this.buildPendingPages(rawPages, adAccounts, longToken),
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
      userToken: longToken,
      tokenExpiresAt,
      pages: this.buildPendingPages(rawPages, adAccounts, longToken),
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

    const chosenPages = selectedPageIds.length
      ? session.pages.filter(p => selectedPageIds.includes(p.id))
      : session.pages;
    if (!chosenPages.length && !session.adAccounts.length) {
      throw new Error('No hay páginas ni cuentas publicitarias disponibles para guardar.');
    }

    if (session.brandId) {
      const existing = await MetaAccountRepository.findByBrand(session.brandId);
      for (const acc of existing) {
        await MetaAccountRepository.delete(acc.id);
      }
    }

    const usedAdAccounts = new Set<string>();
    for (const page of chosenPages) {
      const brand = session.brandId
        ? { id: session.brandId }
        : await MetaBrandResolver.ensureBrand(page.name);
      const adAccount = this.matchAdAccount(page.name, session.adAccounts) || (
        session.adAccounts.length === 1 ? session.adAccounts[0] : undefined
      );
      if (adAccount?.id) usedAdAccounts.add(adAccount.id);

      await MetaAccountRepository.upsert({
        brandId:               brand.id,
        page_id:               page.id,
        page_name:             page.name,
        page_token:            page.access_token,
        page_token_expires_at: session.tokenExpiresAt,
        ig_account_id:         page.ig_account_id,
        ig_username:           page.ig_username,
        ad_account_id:         adAccount?.id || session.adAccountId,
        scope: 'oauth',
      });
      const savedPage = await MetaAccountRepository.findByPageId(page.id);

      if (page.ig_account_id && savedPage) {
        await InstagramAccountRepository.upsert({
          brandId: savedPage.brandId,
          meta_account_id: savedPage.id,
          ig_user_id: page.ig_account_id,
          username: page.ig_username,
          display_name: page.ig_username ? `@${page.ig_username}` : page.ig_account_id,
          access_token: page.access_token,
          scope: 'oauth',
          source: 'oauth',
          expires_at: session.tokenExpiresAt,
        });
      }

      if (adAccount?.id && savedPage) {
        await MetaAdAccountRepository.upsert({
          brandId: savedPage.brandId,
          meta_account_id: savedPage.id,
          ad_account_id: adAccount.id,
          name: adAccount.name || adAccount.id,
          account_id: adAccount.account_id,
          access_token: session.userToken,
          scope: 'oauth',
          source: 'oauth',
          expires_at: session.tokenExpiresAt,
        });
      }
      logger.info(`MetaAuth: página confirmada (MetaAccount) → ${page.name}`);
    }

    for (const adAccount of session.adAccounts) {
      if (usedAdAccounts.has(adAccount.id)) continue;
      const brand = await MetaBrandResolver.ensureBrand(adAccount.name || adAccount.id);
      await MetaAdAccountRepository.upsert({
        brandId: brand.id,
        ad_account_id: adAccount.id,
        name: adAccount.name || adAccount.id,
        account_id: adAccount.account_id,
        access_token: session.userToken,
        expires_at: session.tokenExpiresAt,
        scope: 'oauth_ad_account',
        source: 'oauth',
      });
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

  private matchAdAccount(pageName: string, adAccounts: MetaSdkAdAccount[]) {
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

  private buildPendingPages(rawPages: any[], adAccounts: MetaSdkAdAccount[], userToken: string) {
    if (rawPages.length) {
      return rawPages.map((p: any) => ({
        id:            p.id,
        name:          p.name,
        access_token:  p.access_token,
        ig_account_id: p.instagram_business_account?.id,
        ig_username:   p.instagram_business_account?.username,
      }));
    }

    return [];
  }
}
