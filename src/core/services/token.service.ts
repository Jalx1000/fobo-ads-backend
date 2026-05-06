import axios from 'axios';
import { config } from '../config/env.config';
import { logger } from '../utils/logger';
import { SocialAccountRepository } from '../../modules/accounts/accounts.repository';

const GRAPH_BASE = `https://graph.facebook.com/${config.META_API_VERSION}`;
const TIKTOK_TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const FORM_HEADERS = { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' };

const REFRESH_THRESHOLDS: Record<string, number> = {
  facebook:  7 * 24 * 60 * 60 * 1000,
  instagram: 7 * 24 * 60 * 60 * 1000,
  tiktok:    5 * 60 * 1000,
  google_ads: 5 * 60 * 1000,
  ga4:        5 * 60 * 1000,
  youtube:    5 * 60 * 1000,
  linkedin:  7 * 24 * 60 * 60 * 1000,
};

export class TokenService {
  async getValid(accountId: string): Promise<string> {
    const acc = await SocialAccountRepository.findById(accountId);
    if (!acc) throw new Error(`Cuenta ${accountId} no encontrada`);

    if (acc.needs_reconnect) {
      throw new Error(`La cuenta ${acc.display_name} requiere reconexión manual`);
    }

    // System user o token que no expira
    if (!acc.expires_at) return acc.access_token;

    const remaining = acc.expires_at.getTime() - Date.now();
    const threshold = REFRESH_THRESHOLDS[acc.network] ?? 60 * 60 * 1000;

    if (remaining > threshold) return acc.access_token;

    // Token expirado o por expirar → renovar
    return this.refresh(acc as any);
  }

  async forceRefresh(accountId: string): Promise<void> {
    const acc = await SocialAccountRepository.findById(accountId);
    if (!acc) throw new Error(`Cuenta ${accountId} no encontrada`);
    if (!acc.expires_at) return; // system user, no necesita refresh
    await this.refresh(acc as any);
  }

  private async refresh(acc: any): Promise<string> {
    try {
      switch (acc.network) {
        case 'facebook':
        case 'instagram':
          return await this.refreshMeta(acc);
        case 'tiktok':
          return await this.refreshTikTok(acc);
        default:
          throw new Error(`Red "${acc.network}" no soporta refresh automático`);
      }
    } catch (e: any) {
      logger.error(`TokenService.refresh falló para ${acc.id} (${acc.network}): ${e.message}`);
      await SocialAccountRepository.markNeedsReconnect(acc.id);
      throw e;
    }
  }

  private async refreshMeta(acc: any): Promise<string> {
    if (!config.META_APP_ID || !config.META_APP_SECRET) {
      throw new Error('META_APP_ID o META_APP_SECRET no configurados');
    }
    const res = await axios.get(`${GRAPH_BASE}/oauth/access_token`, {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: config.META_APP_ID,
        client_secret: config.META_APP_SECRET,
        fb_exchange_token: acc.access_token,
      },
    });
    const newToken: string = res.data.access_token;
    const expiresAt = new Date(Date.now() + (res.data.expires_in || 5184000) * 1000);
    await SocialAccountRepository.updateToken(acc.id, {
      access_token: newToken,
      expires_at: expiresAt,
      needs_reconnect: false,
    });
    logger.info(`TokenService: Meta token renovado para ${acc.display_name}`);
    return newToken;
  }

  private async refreshTikTok(acc: any): Promise<string> {
    if (!config.TIKTOK_CLIENT_KEY || !config.TIKTOK_CLIENT_SECRET) {
      throw new Error('TIKTOK_CLIENT_KEY o TIKTOK_CLIENT_SECRET no configurados');
    }
    if (!acc.refresh_token) {
      throw new Error(`Sin refresh_token para TikTok @${acc.username}`);
    }
    if (acc.refresh_expires_at && acc.refresh_expires_at.getTime() <= Date.now()) {
      throw new Error(`Refresh token de TikTok expirado para @${acc.username}`);
    }

    const body = new URLSearchParams({
      client_key: config.TIKTOK_CLIENT_KEY,
      client_secret: config.TIKTOK_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: acc.refresh_token,
    });
    const res = await axios.post(TIKTOK_TOKEN_URL, body.toString(), { headers: FORM_HEADERS });
    const data = res.data.data || res.data;

    const expiresAt = new Date(Date.now() + data.expires_in * 1000);
    const refreshExpiresAt = data.refresh_expires_in
      ? new Date(Date.now() + data.refresh_expires_in * 1000)
      : acc.refresh_expires_at;

    await SocialAccountRepository.updateToken(acc.id, {
      access_token: data.access_token,
      refresh_token: data.refresh_token || acc.refresh_token,
      expires_at: expiresAt,
      refresh_expires_at: refreshExpiresAt,
      needs_reconnect: false,
    });
    logger.info(`TokenService: TikTok token renovado para @${acc.username}`);
    return data.access_token;
  }
}

export const tokenService = new TokenService();
