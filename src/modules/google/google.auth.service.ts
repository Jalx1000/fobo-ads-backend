import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { GoogleAuthRepository } from './google.auth.repository';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL     = 'https://oauth2.googleapis.com/token';
const REVOKE_URL    = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL  = 'https://openidconnect.googleapis.com/v1/userinfo';
const ADMIN_API_URL = 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries';

// Scopes requeridos para GA4 Data API
const SCOPES = [
  'https://www.googleapis.com/auth/analytics.readonly',
  'openid',
  'email',
  'profile',
].join(' ');

// Refresh proactivo si quedan menos de 5 minutos
const REFRESH_SKEW_MS = 5 * 60 * 1000;

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;        // segundos
  refresh_token?: string;    // solo presente en el primer intercambio (prompt=consent)
  scope: string;
  token_type: string;
}

export interface GoogleUserInfo {
  sub: string;               // google_user_id
  email?: string;
  name?: string;
  picture?: string;
}

export class GoogleAuthService {
  private assertCredentials(): void {
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET || !config.GOOGLE_REDIRECT_URI) {
      throw new Error('Missing GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET or GOOGLE_REDIRECT_URI in environment');
    }
  }

  buildAuthorizeUrl(state: string, client?: string): string {
    this.assertCredentials();
    const params = new URLSearchParams({
      client_id: config.GOOGLE_CLIENT_ID as string,
      redirect_uri: config.GOOGLE_REDIRECT_URI as string,
      response_type: 'code',
      scope: SCOPES,
      access_type: 'offline',
      prompt: 'consent',          // Forzar para obtener refresh_token siempre
      state,
    });
    if (client) {
      params.set('login_hint', client);
    }
    return `${AUTHORIZE_URL}?${params.toString()}`;
  }

  async exchangeCodeForToken(code: string, client?: string): Promise<GoogleUserInfo & { properties_count: number }> {
    this.assertCredentials();

    logger.debug(`[Google exchangeCodeForToken] Iniciando. client="${client}" redirect_uri="${config.GOOGLE_REDIRECT_URI}"`);

    const body = new URLSearchParams({
      code,
      client_id: config.GOOGLE_CLIENT_ID as string,
      client_secret: config.GOOGLE_CLIENT_SECRET as string,
      redirect_uri: config.GOOGLE_REDIRECT_URI as string,
      grant_type: 'authorization_code',
    });

    let tokenRes;
    try {
      tokenRes = await axios.post<GoogleTokenResponse>(TOKEN_URL, body.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      logger.debug(`[Google exchangeCodeForToken] Token endpoint OK status=${tokenRes.status}`);
      logger.debug(`[Google exchangeCodeForToken] access_token=${!!tokenRes.data.access_token} (10ch: ${tokenRes.data.access_token?.slice(0, 10)})`);
      logger.debug(`[Google exchangeCodeForToken] refresh_token=${!!tokenRes.data.refresh_token} (10ch: ${tokenRes.data.refresh_token?.slice(0, 10)})`);
      logger.debug(`[Google exchangeCodeForToken] scope="${tokenRes.data.scope}" expires_in=${tokenRes.data.expires_in}`);
    } catch (axiosErr: any) {
      logger.error(`[Google exchangeCodeForToken] axios.post FALLÓ: ${axiosErr.message}`);
      if (axiosErr.response) {
        logger.error(`[Google exchangeCodeForToken] HTTP ${axiosErr.response.status} body=${JSON.stringify(axiosErr.response.data)}`);
      }
      throw axiosErr;
    }

    const tokens = tokenRes.data;
    if (!tokens.access_token) {
      logger.error('[Google exchangeCodeForToken] Sin access_token en respuesta');
      throw new Error('Google token exchange: no access_token in response');
    }
    if (!tokens.refresh_token) {
      logger.error('[Google exchangeCodeForToken] Sin refresh_token — puede que la cuenta ya haya otorgado permisos y Google no emitió uno nuevo. Solución: revocar acceso en myaccount.google.com/permissions y reintentar.');
      throw new Error('Google token exchange: no refresh_token — ensure prompt=consent was set');
    }

    logger.debug('[Google exchangeCodeForToken] Obteniendo userInfo...');
    const userInfo = await this.fetchUserInfo(tokens.access_token);
    logger.debug(`[Google exchangeCodeForToken] userInfo sub="${userInfo.sub}" email="${userInfo.email}"`);

    const token_expiry = new Date(Date.now() + tokens.expires_in * 1000);

    await GoogleAuthRepository.saveAccount({
      google_user_id: userInfo.sub,
      client:         client ?? '',
      email:          userInfo.email,
      access_token:   tokens.access_token,
      refresh_token:  tokens.refresh_token,
      token_expiry,
      scope:          tokens.scope,
    });

    logger.info(`Google account stored for google_user_id=${userInfo.sub}${client ? ` (client=${client})` : ''}`);

    // Automatically discover and save all GA4 properties
    let properties_count = 0;
    try {
      const result = await this.listAndSaveProperties(userInfo.sub);
      properties_count = result.count;
      logger.info(`[Google exchangeCodeForToken] Saved ${properties_count} properties for google_user_id=${userInfo.sub}`);
    } catch (e: any) {
      logger.warn(`[Google exchangeCodeForToken] Could not fetch properties for google_user_id=${userInfo.sub}: ${e.message}`);
    }

    return { ...userInfo, properties_count };
  }

  async refreshAccessToken(google_user_id: string): Promise<string> {
    this.assertCredentials();
    const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
    if (!account) throw new Error(`No Google account stored for google_user_id=${google_user_id}`);

    const body = new URLSearchParams({
      client_id: config.GOOGLE_CLIENT_ID as string,
      client_secret: config.GOOGLE_CLIENT_SECRET as string,
      refresh_token: account.refresh_token,
      grant_type: 'refresh_token',
    });

    const res = await axios.post<GoogleTokenResponse>(TOKEN_URL, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    const tokens = res.data;
    const token_expiry = new Date(Date.now() + tokens.expires_in * 1000);

    await GoogleAuthRepository.saveAccount({
      google_user_id: account.google_user_id,
      client: account.client,
      email: account.email ?? undefined,
      access_token: tokens.access_token,
      refresh_token: account.refresh_token, // Google no rota el refresh_token en cada refresh
      token_expiry,
      scope: tokens.scope ?? account.scope,
    });

    logger.info(`Google token refreshed for google_user_id=${google_user_id}`);
    return tokens.access_token;
  }

  /**
   * Retorna un access_token válido. Refresca proactivamente si quedan <5 min.
   * Es el único punto de acceso al token para el ETL.
   */
  async getValidAccessToken(google_user_id: string): Promise<string> {
    const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
    if (!account) throw new Error(`No Google account stored for google_user_id=${google_user_id}`);

    const timeLeft = account.token_expiry.getTime() - Date.now();
    if (timeLeft > REFRESH_SKEW_MS) {
      return account.access_token;
    }

    return this.refreshAccessToken(google_user_id);
  }

  async fetchUserInfo(accessToken: string): Promise<GoogleUserInfo> {
    const res = await axios.get<GoogleUserInfo>(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.data?.sub) {
      throw new Error('Google userinfo: invalid response (no sub field)');
    }
    return res.data;
  }

  /**
   * Discovers all GA4 properties from the Admin API (paginated, pageSize=200)
   * and upserts them into google_analytics_properties.
   * Returns the total count of properties saved.
   */
  async listAndSaveProperties(google_user_id: string): Promise<{ count: number }> {
    const accessToken = await this.getValidAccessToken(google_user_id);
    let pageToken: string | undefined;
    let totalSaved = 0;

    do {
      const params: Record<string, string> = { pageSize: '200' };
      if (pageToken) params.pageToken = pageToken;

      const res = await axios.get(ADMIN_API_URL, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params,
      });

      const summaries: any[] = res.data.accountSummaries || [];
      for (const account of summaries) {
        for (const prop of account.propertySummaries || []) {
          await GoogleAuthRepository.upsertProperty({
            google_user_id,
            property_id: prop.property,       // "properties/XXXXXXXXX"
            property_name: prop.displayName,
          });
          totalSaved++;
        }
      }
      pageToken = res.data.nextPageToken;
    } while (pageToken);

    return { count: totalSaved };
  }

  /**
   * Returns the list of properties for a given account from the database.
   */
  async listProperties(google_user_id: string): Promise<{ propertyId: string; displayName: string; is_active: boolean }[]> {
    const props = await GoogleAuthRepository.findPropertiesByGoogleUserId(google_user_id);
    return props.map((p) => ({
      propertyId: p.property_id,
      displayName: p.property_name ?? p.property_id,
      is_active: p.is_active,
    }));
  }

  /**
   * Refreshes tokens for all Google accounts that expire within the next hour.
   * Safe to call from a cron job or manually. Returns per-account results.
   */
  async refreshAllExpiring(): Promise<{ total: number; refreshed: number; errors: number; results: Array<{ google_user_id: string; email: string | null; action: string; error?: string }> }> {
    const accounts = await GoogleAuthRepository.findAll();
    const ONE_HOUR_MS = 60 * 60 * 1000;
    const results: Array<{ google_user_id: string; email: string | null; action: string; error?: string }> = [];
    let refreshed = 0;
    let errors = 0;

    for (const account of accounts) {
      const timeLeft = account.token_expiry.getTime() - Date.now();
      if (timeLeft > ONE_HOUR_MS) {
        results.push({ google_user_id: account.google_user_id, email: account.email ?? null, action: 'skipped' });
        continue;
      }
      try {
        await this.refreshAccessToken(account.google_user_id);
        refreshed++;
        results.push({ google_user_id: account.google_user_id, email: account.email ?? null, action: 'refreshed' });
      } catch (e: any) {
        errors++;
        logger.error(`[Google refreshAll] Failed for google_user_id=${account.google_user_id}: ${e.message}`);
        results.push({ google_user_id: account.google_user_id, email: account.email ?? null, action: 'error', error: e.message });
      }
    }

    logger.info(`[Google refreshAll] Done. total=${accounts.length} refreshed=${refreshed} errors=${errors}`);
    return { total: accounts.length, refreshed, errors, results };
  }

  async revokeToken(access_token: string): Promise<void> {
    await axios.post(REVOKE_URL, null, {
      params: { token: access_token },
    });
  }
}
