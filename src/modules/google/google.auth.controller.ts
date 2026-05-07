import { Request, Response } from 'express';
import crypto from 'crypto';
import { GoogleAuthService } from './google.auth.service';
import { GoogleAuthRepository } from './google.auth.repository';
import { logger } from '../../core/utils/logger';

const STATE_COOKIE    = 'google_oauth_state';
const CLIENT_COOKIE   = 'google_oauth_client';
const COOKIE_MAX_AGE_S = 10 * 60; // 600 segundos

export class GoogleAuthController {
  private authService: GoogleAuthService;

  constructor() {
    this.authService = new GoogleAuthService();
  }

  public login = async (req: Request, res: Response): Promise<void> => {
    try {
      const state = crypto.randomBytes(16).toString('hex');
      const client = typeof req.query.client === 'string' ? req.query.client : '';
      const url = this.authService.buildAuthorizeUrl(state, client || undefined);

      // SameSite=None; Secure es necesario para flujos OAuth cross-site con HTTPS.
      const sameSite = 'None; Secure';
      const cookies = [
        `${STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${COOKIE_MAX_AGE_S}`,
      ];
      if (client) {
        cookies.push(
          `${CLIENT_COOKIE}=${encodeURIComponent(client)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${COOKIE_MAX_AGE_S}`,
        );
      }
      res.setHeader('Set-Cookie', cookies);
      res.redirect(url);
    } catch (error: any) {
      logger.error(`Google login start failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public callback = async (req: Request, res: Response): Promise<void> => {
    try {
      const { code, state, error } = req.query;

      logger.debug(`[Google callback] query.state="${state}" query.error="${error}" query.code_present=${!!code}`);
      logger.debug(`[Google callback] raw Cookie header: ${req.headers.cookie || '(none)'}`);

      const savedState = this.readCookie(req, STATE_COOKIE);
      const rawClient  = this.readCookie(req, CLIENT_COOKIE);
      logger.debug(`[Google callback] savedState="${savedState}" rawClient="${rawClient}"`);
      logger.debug(`[Google callback] state match=${savedState === state}`);

      if (error) {
        logger.warn(`[Google callback] Google returned error: ${error}`);
        const msg = encodeURIComponent(String(error));
        res.redirect(`/cuentas?google_error=${msg}`);
        return;
      }

      if (!code || typeof code !== 'string') {
        logger.warn('[Google callback] Missing or invalid code in query');
        res.redirect('/cuentas?google_error=missing_code');
        return;
      }

      if (!savedState || savedState !== state) {
        logger.warn(`[Google callback] State mismatch — savedState="${savedState}" vs query.state="${state}". Cookie header presente: ${!!req.headers.cookie}`);
        res.redirect('/cuentas?google_error=invalid_state');
        return;
      }

      const client = rawClient ? decodeURIComponent(rawClient) : undefined;
      logger.debug(`[Google callback] client resolved to: "${client}"`);

      const result = await this.authService.exchangeCodeForToken(code, client);

      // Limpiar cookies de estado
      res.setHeader('Set-Cookie', [
        `${STATE_COOKIE}=; Path=/; HttpOnly; Max-Age=0`,
        `${CLIENT_COOKIE}=; Path=/; HttpOnly; Max-Age=0`,
      ]);
      res.redirect(`/cuentas?google_connected=true&properties=${result.properties_count}`);
    } catch (error: any) {
      logger.error(`[Google callback] EXCEPTION: ${error.message}`);
      logger.error(`[Google callback] Stack: ${error.stack}`);
      if (error.response) {
        logger.error(`[Google callback] HTTP status: ${error.response.status} body: ${JSON.stringify(error.response.data)}`);
      }
      res.redirect('/cuentas?google_error=exchange_failed');
    }
  };

  public refresh = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = req.body?.google_user_id as string | undefined;
      if (!google_user_id) {
        res.status(400).json({ error: 'Missing google_user_id' });
        return;
      }
      const access_token = await this.authService.refreshAccessToken(google_user_id);
      res.status(200).json({ success: true, access_token });
    } catch (error: any) {
      logger.error(`Google token refresh failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public revoke = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = req.body?.google_user_id as string | undefined;
      if (!google_user_id) {
        res.status(400).json({ error: 'Missing google_user_id' });
        return;
      }
      const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
      if (!account) {
        res.status(404).json({ error: `No account for google_user_id=${google_user_id}` });
        return;
      }
      await this.authService.revokeToken(account.access_token);
      await GoogleAuthRepository.deleteByGoogleUserId(google_user_id);
      res.status(200).json({ success: true });
    } catch (error: any) {
      logger.error(`Google token revoke failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public getAccounts = async (req: Request, res: Response): Promise<void> => {
    try {
      const client = typeof req.query.client === 'string' ? req.query.client : undefined;
      const accounts = client
        ? await GoogleAuthRepository.findByClient(client)
        : await GoogleAuthRepository.findAll();

      // No exponer tokens al frontend — incluir active_properties_count
      const safe = accounts.map(({ access_token, refresh_token, _count, properties, ...rest }) => ({
        ...rest,
        active_properties_count: _count?.properties ?? 0,
        active_properties: properties ?? [],
      }));
      res.status(200).json(safe);
    } catch (error: any) {
      logger.error(`Google getAccounts failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * GET /google/auth/properties?google_user_id=...
   * Lists all properties for a given account (from DB, not API).
   * Returns fields mapped for the frontend: propertyId, displayName, accountName, is_active.
   */
  public listProperties = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = typeof req.query.google_user_id === 'string' ? req.query.google_user_id : undefined;
      if (!google_user_id) {
        res.status(400).json({ error: 'Missing google_user_id' });
        return;
      }
      const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
      const properties = await GoogleAuthRepository.findPropertiesByGoogleUserId(google_user_id);
      const accountLabel = account?.email ?? google_user_id;
      res.status(200).json(
        properties.map((p) => ({
          propertyId:  p.property_id,
          displayName: p.property_name ?? p.property_id,
          accountName: accountLabel,
          is_active:   p.is_active,
        })),
      );
    } catch (error: any) {
      logger.error(`Google listProperties failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * GET /google/accounts/:google_user_id/properties
   * Same as listProperties but via path param.
   */
  public getPropertiesByAccount = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = String(req.params.google_user_id ?? '');
      if (!google_user_id) {
        res.status(400).json({ error: 'Missing google_user_id' });
        return;
      }
      const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
      const properties = await GoogleAuthRepository.findPropertiesByGoogleUserId(google_user_id);
      const accountLabel = account?.email ?? google_user_id;
      res.status(200).json(
        properties.map((p) => ({
          propertyId:  p.property_id,
          displayName: p.property_name ?? p.property_id,
          accountName: accountLabel,
          is_active:   p.is_active,
        })),
      );
    } catch (error: any) {
      logger.error(`Google getPropertiesByAccount failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * PATCH /google/auth/property
   * Upsert + toggle is_active for a specific property.
   * Body: { google_user_id, property_id, property_name?: string, is_active?: boolean }
   */
  public updateProperty = async (req: Request, res: Response): Promise<void> => {
    try {
      const { google_user_id, property_id, property_name, is_active } = req.body as {
        google_user_id?: string;
        property_id?: string;
        property_name?: string;
        is_active?: boolean;
      };

      if (!google_user_id || !property_id) {
        res.status(400).json({ error: 'Missing google_user_id or property_id' });
        return;
      }

      const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
      if (!account) {
        res.status(404).json({ error: `No account for google_user_id=${google_user_id}` });
        return;
      }

      // Upsert the property (creates if not present, keeps is_active logic)
      await GoogleAuthRepository.upsertProperty({
        google_user_id,
        property_id,
        property_name,
      });

      // If is_active is explicitly provided, apply it; otherwise default to true (backward compat)
      const activeValue = typeof is_active === 'boolean' ? is_active : true;
      await GoogleAuthRepository.setPropertyActive(google_user_id, property_id, activeValue);

      res.status(200).json({ success: true });
    } catch (error: any) {
      logger.error(`Google updateProperty failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * POST /google/auth/refresh-all
   * Refreshes tokens for all GA4 accounts expiring within the next hour.
   * Intended for cron use or manual triggering.
   */
  public refreshAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.authService.refreshAllExpiring();
      res.status(200).json(result);
    } catch (error: any) {
      logger.error(`Google refreshAll failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  private readCookie(req: Request, name: string): string | undefined {
    const found = (req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${name}=`));
    if (!found) return undefined;
    return found.slice(`${name}=`.length);
  }
}
