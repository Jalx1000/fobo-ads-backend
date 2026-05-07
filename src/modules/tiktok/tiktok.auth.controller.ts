import { Request, Response } from 'express';
import crypto from 'crypto';
import { TiktokAuthService } from './tiktok.auth.service';
import { TiktokAuthRepository } from './tiktok.auth.repository';
import { logger } from '../../core/utils/logger';

const STATE_COOKIE = 'tiktok_oauth_state';
const CLIENT_COOKIE = 'tiktok_oauth_client';
const TICKET_COOKIE = 'tiktok_qr_ticket';
const COOKIE_MAX_AGE_S = 10 * 60;

export class TiktokAuthController {
  private authService: TiktokAuthService;

  constructor() {
    this.authService = new TiktokAuthService();
  }

  // --- Web OAuth flow ---

  public login = async (req: Request, res: Response): Promise<void> => {
    try {
      const state = crypto.randomBytes(16).toString('hex');
      const client = typeof req.query.client === 'string' ? req.query.client : '';
      const url = this.authService.buildAuthorizeUrl(state);

      const cookies = [
        `${STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_S}`,
      ];
      if (client) {
        cookies.push(
          `${CLIENT_COOKIE}=${encodeURIComponent(client)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_S}`,
        );
      }
      res.setHeader('Set-Cookie', cookies);
      res.redirect(url);
    } catch (error: any) {
      logger.error(`TikTok login start failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public callback = async (req: Request, res: Response): Promise<void> => {
    try {
      const { code, state, error, error_description } = req.query;

      if (error) {
        res.redirect(`/tiktok?error=${encodeURIComponent(String(error))}&error_description=${encodeURIComponent(String(error_description || ''))}`);
        return;
      }

      if (!code || typeof code !== 'string') {
        res.redirect('/tiktok?error=missing_code');
        return;
      }

      const savedState = this.readStateCookie(req);
      if (!savedState || savedState !== state) {
        res.redirect('/tiktok?error=invalid_state');
        return;
      }

      const rawClient = this.readCookie(req, CLIENT_COOKIE);
      const client = rawClient ? decodeURIComponent(rawClient) : undefined;

      const tokens = await this.authService.exchangeCodeForToken(code, client);

      res.setHeader('Set-Cookie', [
        `${STATE_COOKIE}=; Path=/; HttpOnly; Max-Age=0`,
        `${CLIENT_COOKIE}=; Path=/; HttpOnly; Max-Age=0`,
      ]);
      res.redirect(`/tiktok?connected=${encodeURIComponent(tokens.open_id)}`);
    } catch (error: any) {
      logger.error(`TikTok callback failed: ${error.response?.data ? JSON.stringify(error.response.data) : error.message}`);
      res.redirect(`/tiktok?error=exchange_failed`);
    }
  };

  // --- Token management ---

  public refresh = async (req: Request, res: Response): Promise<void> => {
    try {
      const open_id = (req.body?.open_id || req.query.open_id) as string | undefined;
      const refreshTokenOverride = (req.body?.refresh_token || req.query.refresh_token) as string | undefined;

      let refreshToken = refreshTokenOverride;
      if (!refreshToken && open_id) {
        const account = await TiktokAuthRepository.findByOpenId(open_id);
        if (!account) {
          res.status(404).json({ error: `No account for open_id=${open_id}` });
          return;
        }
        refreshToken = account.refresh_token;
      }

      if (!refreshToken) {
        res.status(400).json({ error: 'Missing open_id or refresh_token' });
        return;
      }

      const tokens = await this.authService.refreshAccessToken(refreshToken);
      res.status(200).json({
        success: true,
        open_id: tokens.open_id,
        scope: tokens.scope,
        expires_in: tokens.expires_in,
        refresh_expires_in: tokens.refresh_expires_in,
      });
    } catch (error: any) {
      this.sendOauthError(res, error, 'refresh');
    }
  };

  public revoke = async (req: Request, res: Response): Promise<void> => {
    try {
      const open_id = (req.body?.open_id || req.query.open_id) as string | undefined;
      if (!open_id) {
        res.status(400).json({ error: 'Missing open_id' });
        return;
      }
      const account = await TiktokAuthRepository.findByOpenId(open_id);
      if (!account) {
        res.status(404).json({ error: `No account for open_id=${open_id}` });
        return;
      }
      await this.authService.revokeToken(account.access_token);
      await TiktokAuthRepository.deleteByOpenId(open_id);
      res.status(200).json({ success: true });
    } catch (error: any) {
      this.sendOauthError(res, error, 'revoke');
    }
  };

  // --- QR code flow ---

  public qrStart = async (_req: Request, res: Response): Promise<void> => {
    try {
      const state  = crypto.randomBytes(16).toString('hex');
      const ticket = crypto.randomBytes(16).toString('hex');

      const qr = await this.authService.getQrCode(state);

      // TikTok returns client_ticket=tobefilled — replace with our own ticket for integrity check
      qr.scan_qrcode_url = qr.scan_qrcode_url.replace('client_ticket=tobefilled', `client_ticket=${ticket}`);

      res.setHeader(
        'Set-Cookie',
        `${TICKET_COOKIE}=${ticket}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_S}`,
      );
      res.status(200).json({ ...qr, state });
    } catch (error: any) {
      this.sendOauthError(res, error, 'qrStart');
    }
  };

  public qrCheck = async (req: Request, res: Response): Promise<void> => {
    try {
      const token = (req.query.token || req.body?.token) as string | undefined;
      if (!token) {
        res.status(400).json({ error: 'Missing token' });
        return;
      }

      const status = await this.authService.checkQrCode(token);

      // Security advisory: Verify integrity using client_ticket
      const savedTicket = this.readCookie(req, TICKET_COOKIE);
      if (status.client_ticket && savedTicket && status.client_ticket !== savedTicket) {
        logger.error('TikTok QR integrity check failed: client_ticket mismatch');
        res.status(403).json({ error: 'Security integrity check failed' });
        return;
      }

      // When TikTok confirms the QR, immediately exchange the code for tokens.
      if (status.status === 'confirmed') {
        if (!status.code) {
          logger.error(`[TikTok QR check] confirmed but no code — full status: ${JSON.stringify(status)}`);
          res.status(500).json({ error: 'TikTok confirmed QR but returned no authorization code' });
          return;
        }
        logger.debug(`[TikTok QR check] exchanging code for tokens...`);
        try {
          // redirect_uri is always sent — TikTok v2 requires it even in QR flow.
          const tokens = await this.authService.exchangeCodeForToken(status.code, undefined);
          res.setHeader('Set-Cookie', `${TICKET_COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
          res.status(200).json({
            status: 'confirmed',
            open_id: tokens.open_id,
            scope: tokens.scope,
            expires_in: tokens.expires_in,
            refresh_expires_in: tokens.refresh_expires_in,
          });
        } catch (exchangeErr: any) {
          logger.error(`[TikTok QR check] exchangeCodeForToken failed: ${exchangeErr.message}`);
          if (exchangeErr.response) {
            logger.error(`[TikTok QR check] TikTok HTTP ${exchangeErr.response.status}: ${JSON.stringify(exchangeErr.response.data)}`);
          }
          res.status(500).json({ error: `Token exchange failed: ${exchangeErr.message}` });
        }
        return;
      }

      res.status(200).json(status);
    } catch (error: any) {
      this.sendOauthError(res, error, 'qrCheck');
    }
  };

  // --- helpers ---

  private readCookie(req: Request, name: string): string | undefined {
    const cookieHeader = req.headers.cookie || '';
    return cookieHeader
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${name}=`))
      ?.split('=')[1];
  }

  private readStateCookie(req: Request): string | undefined {
    return this.readCookie(req, STATE_COOKIE);
  }

  private sendOauthError(res: Response, error: any, where: string): void {
    const status = error.response?.status || 500;
    const payload = error.response?.data || { error: error.message || 'Internal Server Error' };
    logger.error(`TikTok ${where} failed: ${JSON.stringify(payload)}`);
    res.status(status).json(payload);
  }
}
