import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { TiktokAuthRepository, TiktokProfileInfo } from './tiktok.auth.repository';

const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const REVOKE_URL = 'https://open.tiktokapis.com/v2/oauth/revoke/';
const QR_GET_URL = 'https://open.tiktokapis.com/v2/oauth/get_qrcode/';
const QR_CHECK_URL = 'https://open.tiktokapis.com/v2/oauth/check_qrcode/';
const USER_INFO_URL = 'https://open.tiktokapis.com/v2/user/info/';

const FORM_HEADERS = {
  'Content-Type': 'application/x-www-form-urlencoded',
  'Cache-Control': 'no-cache',
};

// Refresh proactively if less than 5 minutes remain.
const REFRESH_SKEW_MS = 5 * 60 * 1000;

export interface TiktokTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in?: number; // Optional as it might be missing on some refresh responses
  open_id: string;
  scope: string;
  token_type: string;
}

export interface TiktokQrCodeResponse {
  scan_qrcode_url: string;
  token: string;
  expire_in?: number;
}

export interface TiktokQrCheckResponse {
  status: 'new' | 'scanned' | 'confirmed' | 'expired' | 'utilised';
  client_ticket?: string;
  redirect_uri?: string;
  code?: string;
  error?: string;
  error_description?: string;
}

export class TiktokAuthService {
  private assertCredentials(): void {
    if (!config.TIKTOK_CLIENT_KEY || !config.TIKTOK_CLIENT_SECRET || !config.TIKTOK_REDIRECT_URI) {
      throw new Error('Missing TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET or TIKTOK_REDIRECT_URI in environment');
    }
  }

  buildAuthorizeUrl(state: string): string {
    this.assertCredentials();
    const params = new URLSearchParams({
      client_key: config.TIKTOK_CLIENT_KEY as string,
      scope: config.TIKTOK_SCOPES,
      response_type: 'code',
      redirect_uri: config.TIKTOK_REDIRECT_URI as string,
      state,
    });
    return `${AUTHORIZE_URL}?${params.toString()}`;
  }

  async exchangeCodeForToken(code: string, client?: string, skipRedirectUri = false): Promise<TiktokTokenResponse> {
    this.assertCredentials();
    const params: Record<string, string> = {
      client_key:    config.TIKTOK_CLIENT_KEY as string,
      client_secret: config.TIKTOK_CLIENT_SECRET as string,
      code,
      grant_type: 'authorization_code',
      // redirect_uri is ALWAYS required by TikTok v2, including QR code flow.
      // The skipRedirectUri flag is kept for backward compatibility but is no longer used.
      redirect_uri: config.TIKTOK_REDIRECT_URI as string,
    };
    const body = new URLSearchParams(params);

    logger.debug(`[TikTok token exchange] body=${body.toString()}`);

    const response = await axios.post(TOKEN_URL, body.toString(), { headers: FORM_HEADERS });

    logger.debug(`[TikTok token exchange raw response] ${JSON.stringify(response.data)}`);

    // TikTok v2 sometimes wraps the response in a 'data' field
    let tokenData = response.data;
    if (tokenData.data && tokenData.data.access_token) {
      tokenData = tokenData.data;
    }

    logger.debug(`[TikTok token exchange] processed tokenData: ${JSON.stringify(tokenData)}`);
    this.ensureTokenResponse(tokenData);

    const tokens = tokenData as TiktokTokenResponse;

    // After token exchange, proactively fetch basic profile info
    let profile: TiktokProfileInfo | undefined;
    try {
      profile = await this.fetchUserProfile(tokens.access_token);
    } catch (e: any) {
      logger.warn(`Could not fetch TikTok profile for open_id=${tokens.open_id}: ${e.message}`);
    }

    await TiktokAuthRepository.saveAccount(tokens, profile, client);
    logger.info(`TikTok account stored for open_id=${tokens.open_id}${client ? ` (client=${client})` : ''}`);
    return tokens;
  }

  async refreshAccessToken(refreshToken: string): Promise<TiktokTokenResponse> {
    this.assertCredentials();
    const body = new URLSearchParams({
      client_key: config.TIKTOK_CLIENT_KEY as string,
      client_secret: config.TIKTOK_CLIENT_SECRET as string,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    const response = await axios.post(TOKEN_URL, body.toString(), { headers: FORM_HEADERS });
    
    let tokenData = response.data;
    if (tokenData.data && tokenData.data.access_token) {
      tokenData = tokenData.data;
    }

    this.ensureTokenResponse(tokenData);
    const tokens = tokenData as TiktokTokenResponse;

    // Rolling refresh: TikTok may return a different refresh_token — always persist it.
    await TiktokAuthRepository.saveAccount(tokens);
    return tokens;
  }

  /**
   * Returns a valid access token for a given open_id, refreshing proactively
   * if it is expired or about to expire. Throws if the refresh token itself
   * is expired (user must re-authorize).
   */
  async getValidAccessToken(open_id: string): Promise<string> {
    const account = await TiktokAuthRepository.findByOpenId(open_id);
    if (!account) throw new Error(`No TikTok account stored for open_id=${open_id}`);

    const now = Date.now();
    if (account.expires_at.getTime() - now > REFRESH_SKEW_MS) {
      return account.access_token;
    }

    if (account.refresh_expires_at.getTime() <= now) {
      throw new Error(`Refresh token expired for open_id=${open_id} — user must re-authorize`);
    }

    const refreshed = await this.refreshAccessToken(account.refresh_token);
    return refreshed.access_token;
  }

  async fetchUserProfile(accessToken: string): Promise<TiktokProfileInfo> {
    // Fields from TikTok v2 Documentation (Login Kit and Manage User Tokens)
    const fields = 'display_name,avatar_url,follower_count,following_count,likes_count,video_count';
    const response = await axios.get(USER_INFO_URL, {
      params: { fields },
      headers: { 'Authorization': `Bearer ${accessToken}` }
    });

    if (!response.data || !response.data.data || !response.data.data.user) {
      throw new Error('Invalid user info response from TikTok');
    }

    const u = response.data.data.user;
    return {
      display_name: u.display_name,
      avatar_url: u.avatar_url,
      follower_count: u.follower_count,
      following_count: u.following_count,
      likes_count: u.likes_count,
      video_count: u.video_count,
    };
  }

  async revokeToken(accessToken: string): Promise<void> {
    this.assertCredentials();
    const body = new URLSearchParams({
      client_key: config.TIKTOK_CLIENT_KEY as string,
      client_secret: config.TIKTOK_CLIENT_SECRET as string,
      token: accessToken,
    });
    await axios.post(REVOKE_URL, body.toString(), { headers: FORM_HEADERS });
  }

  async getQrCode(state: string): Promise<TiktokQrCodeResponse> {
    this.assertCredentials();
    const body = new URLSearchParams({
      client_key:   config.TIKTOK_CLIENT_KEY as string,
      scope:        config.TIKTOK_SCOPES,
      state,
      redirect_uri: config.TIKTOK_REDIRECT_URI as string,
    });
    const response = await axios.post(QR_GET_URL, body.toString(), { headers: FORM_HEADERS });

    // TikTok v2 wraps response in { data: { scan_qrcode_url, token, ... }, error: { code, message } }
    let qrData = response.data;
    if (qrData.data && qrData.data.scan_qrcode_url) {
      qrData = qrData.data;
    }
    return qrData as TiktokQrCodeResponse;
  }

  async checkQrCode(token: string): Promise<TiktokQrCheckResponse> {
    this.assertCredentials();
    const body = new URLSearchParams({
      client_key: config.TIKTOK_CLIENT_KEY as string,
      client_secret: config.TIKTOK_CLIENT_SECRET as string,
      token,
    });
    const response = await axios.post(QR_CHECK_URL, body.toString(), { headers: FORM_HEADERS });

    logger.debug(`[TikTok QR check raw] ${JSON.stringify(response.data)}`);

    // TikTok v2 wraps response in { data: { status, ... }, error: { ... } }
    let statusData = response.data;
    if (statusData.data && typeof statusData.data.status === 'string') {
      statusData = statusData.data;
    }

    // When confirmed, TikTok may embed the code inside redirect_uri as a query param.
    // Extract it so the controller can exchange it for tokens.
    if (statusData.status === 'confirmed' && statusData.redirect_uri && !statusData.code) {
      try {
        const url = new URL(statusData.redirect_uri);
        const code = url.searchParams.get('code');
        if (code) {
          logger.debug(`[TikTok QR check] extracted code from redirect_uri`);
          statusData.code = code;
        }
      } catch {
        // redirect_uri is not a URL-parseable string — leave code undefined.
      }
    }

    logger.debug(`[TikTok QR check] status=${statusData.status} has_code=${!!statusData.code} redirect_uri=${statusData.redirect_uri ?? 'none'}`);
    return statusData as TiktokQrCheckResponse;
  }

  private ensureTokenResponse(data: Partial<TiktokTokenResponse> & { error?: string; error_description?: string }): void {
    if (!data || !data.access_token || !data.open_id) {
      const err = data?.error_description || data?.error || 'Invalid token response';
      throw new Error(`TikTok token error: ${err}`);
    }
  }
}
