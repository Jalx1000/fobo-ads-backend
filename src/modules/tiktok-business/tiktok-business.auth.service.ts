import crypto from 'crypto';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { tiktokBusinessSdk } from './tiktok-business.sdk';
import { TiktokBusinessRepository } from './tiktok-business.repository';

const AUTHORIZE_URL = 'https://business-api.tiktok.com/portal/auth';
const ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;

function businessAppId(): string | undefined {
  return config.TIKTOK_BUSINESS_APP_ID || config.TIKTOK_BUSINESS_CLIENT_KEY || config.TIKTOK_CLIENT_KEY;
}

function businessSecret(): string | undefined {
  return config.TIKTOK_BUSINESS_CLIENT_SECRET || config.TIKTOK_CLIENT_SECRET;
}

function businessRedirectUri(): string | undefined {
  return config.TIKTOK_BUSINESS_REDIRECT_URI;
}

function unwrapData(response: any): any {
  return response?.data ?? response;
}

function normalizeAdvertisers(response: any): Array<{ advertiser_id: string; advertiser_name?: string }> {
  const data = unwrapData(response);
  const list = data?.list || data?.advertisers || data?.advertiser_ids || [];
  if (!Array.isArray(list)) return [];

  return list.map((item: any) => {
    if (typeof item === 'string') return { advertiser_id: item };
    return {
      advertiser_id: String(item.advertiser_id || item.id || item.advertiserId || ''),
      advertiser_name: item.advertiser_name || item.name || item.advertiserName,
    };
  }).filter((item) => item.advertiser_id);
}

export class TiktokBusinessAuthService {
  private assertCredentials() {
    if (!businessAppId() || !businessSecret() || !businessRedirectUri()) {
      throw new Error('Faltan credenciales TIKTOK_BUSINESS_APP_ID/CLIENT_KEY, TIKTOK_BUSINESS_CLIENT_SECRET o TIKTOK_BUSINESS_REDIRECT_URI');
    }
  }

  buildAuthorizeUrl(): string {
    this.assertCredentials();
    const state = crypto.randomBytes(16).toString('hex');
    const params = new URLSearchParams({
      app_id: businessAppId() as string,
      redirect_uri: businessRedirectUri() as string,
      state,
    });

    if (config.TIKTOK_BUSINESS_SCOPES) {
      params.set('scope', config.TIKTOK_BUSINESS_SCOPES);
    }

    return `${AUTHORIZE_URL}?${params.toString()}`;
  }

  async handleCallback(code: string) {
    this.assertCredentials();
    const appId = businessAppId() as string;
    const secret = businessSecret() as string;

    const tokenResponse = await tiktokBusinessSdk.exchangeCode({ appId, secret, authCode: code });
    const tokenData = unwrapData(tokenResponse);
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      throw new Error('TikTok Business no devolvio access_token');
    }

    const advertisersResponse = await tiktokBusinessSdk.getAdvertisers({ appId, secret, accessToken });
    const advertisers = normalizeAdvertisers(advertisersResponse);

    if (!advertisers.length) {
      logger.warn('TikTok Business OAuth completo, pero no devolvio advertisers autorizados');
    }

    const expiresIn = Number(tokenData.expires_in) || ACCESS_TOKEN_TTL_SECONDS;
    const refreshExpiresIn = Number(tokenData.refresh_expires_in) || REFRESH_TOKEN_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    const refreshExpiresAt = tokenData.refresh_token ? new Date(Date.now() + refreshExpiresIn * 1000) : undefined;

    const saved = [];
    for (const advertiser of advertisers) {
      const account = await TiktokBusinessRepository.upsertAdvertiser({
        advertiserId: advertiser.advertiser_id,
        advertiserName: advertiser.advertiser_name,
        accessToken,
        refreshToken: tokenData.refresh_token,
        expiresAt,
        refreshExpiresAt,
        scope: tokenData.scope || config.TIKTOK_BUSINESS_SCOPES,
      });
      saved.push(account);
    }

    return { count: saved.length, advertisers: saved };
  }
}
