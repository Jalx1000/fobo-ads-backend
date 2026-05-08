import { Request, Response } from 'express';
import crypto from 'crypto';
import { MetaAuthService } from './meta.auth.service';
import { MetaAccountRepository } from './meta.account.repository';
import { logger } from '../../core/utils/logger';
import { prisma } from '../../core/database/prisma.service';

// Almacén temporal de estados OAuth en memoria (suficiente para MVP de 1 servidor)
// En producción multi-instancia usar Redis o DB.
const pendingStates = new Map<string, { brandId: string; createdAt: number }>();
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutos

export class MetaAuthController {
  private authService = new MetaAuthService();

  /**
   * GET /meta/auth?brandId=xxx
   * Inicia el flujo OAuth de Facebook Login para una marca.
   */
  public login = async (req: Request, res: Response): Promise<void> => {
    const { brandId } = req.query;

    if (!brandId || typeof brandId !== 'string') {
      res.status(400).json({ error: 'Falta el parámetro brandId (UUID o slug de la marca)' });
      return;
    }

    // Acepta UUID o slug
    const brand = await prisma.brand.findFirst({
      where: { OR: [{ id: brandId }, { slug: brandId }] },
    });

    if (!brand) {
      res.status(404).json({ error: `Marca "${brandId}" no encontrada. Usa GET /brands para ver la lista.` });
      return;
    }

    const state = crypto.randomBytes(16).toString('hex');
    pendingStates.set(state, { brandId: brand.id, createdAt: Date.now() });

    // Limpiar estados viejos
    for (const [key, val] of pendingStates.entries()) {
      if (Date.now() - val.createdAt > STATE_TTL_MS) pendingStates.delete(key);
    }

    try {
      const url = this.authService.buildAuthorizeUrl(brandId, state);
      res.redirect(url);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  };

  /**
   * GET /auth/meta/callback?code=XXX&state=YYY
   * Facebook redirige aquí después de que el usuario autoriza.
   */
  public callback = async (req: Request, res: Response): Promise<void> => {
    const { code, state, error, error_description } = req.query;

    // Log completo de lo que llega — útil para depurar
    logger.info(`MetaAuth callback params: ${JSON.stringify(req.query)}`);

    if (error) {
      logger.warn(`MetaAuth callback error: ${error} — ${error_description}`);
      res.status(400).json({ error: error_description || error, hint: 'Facebook rechazó la autorización' });
      return;
    }

    if (!code || !state || typeof code !== 'string' || typeof state !== 'string') {
      res.status(400).json({
        error: 'Parámetros inválidos en el callback',
        received: req.query,
        hint: 'Verifica que la Redirect URI esté registrada en Facebook Developer Console',
      });
      return;
    }

    const pending = pendingStates.get(state);
    if (!pending) {
      res.status(400).json({ error: 'State inválido o expirado. Vuelve a intentar la conexión.' });
      return;
    }
    pendingStates.delete(state);

    try {
      const sessionId = await this.authService.handleCallback(code, pending.brandId);
      const pendingSession = this.authService.getPendingSession(sessionId);
      await this.authService.confirmPages(sessionId, pendingSession?.pages.map(p => p.id) || []);
      logger.info(`MetaAuth: activos Meta guardados para brand ${pending.brandId}`);
      res.redirect(`/cuentas?metaConnected=1&brandId=${pending.brandId}`);
    } catch (e: any) {
      logger.error(`MetaAuth callback failed: ${e.message}`);
      res.redirect(`/marcas?error=${encodeURIComponent(e.message)}`);
    }
  };

  /**
   * POST /meta/auth/sdk-token
   * Recibe el token del JS SDK (popup OAuth), crea sesión de páginas pendientes.
   * Body: { accessToken: string, brandId: string }
   */
  public handleSdkToken = async (req: Request, res: Response): Promise<void> => {
    const { accessToken, brandId } = req.body;
    if (!accessToken) {
      res.status(400).json({ error: 'Falta el campo accessToken' });
      return;
    }
    try {
      // brandId es opcional; cuando viene vacío se crean/actualizan marcas por nombre.
      const sessionId = await this.authService.handleSdkToken(accessToken, brandId ?? null);
      const pendingSession = this.authService.getPendingSession(sessionId);
      const pageIds = pendingSession?.pages.map(p => p.id) || [];
      await this.authService.confirmPages(sessionId, pageIds);
      res.json({
        success: true,
        pages: pageIds.length,
        adAccounts: pendingSession?.adAccounts.length || 0,
      });
    } catch (e: any) {
      logger.error(`MetaAuth SDK token: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  /**
   * GET /meta/pages/pending?session=xxx
   * Devuelve la lista de páginas disponibles para una sesión OAuth pendiente.
   */
  public getPendingPages = async (req: Request, res: Response): Promise<void> => {
    const { session } = req.query;
    if (!session || typeof session !== 'string') {
      res.status(400).json({ error: 'Falta el parámetro session' });
      return;
    }
    const data = this.authService.getPendingSession(session);
    if (!data) {
      res.status(404).json({ error: 'Sesión expirada o inválida. Vuelve a conectar la cuenta.' });
      return;
    }
    res.json({
      brandId: data.brandId,
      pages: data.pages.map(p => ({
        id:           p.id,
        name:         p.name,
        ig_username:  p.ig_username,
        ig_account_id: p.ig_account_id,
      })),
    });
  };

  /**
   * POST /meta/pages/confirm
   * Guarda solo las páginas seleccionadas por el usuario.
   * Body: { session: string, pageIds: string[] }
   */
  public confirmPages = async (req: Request, res: Response): Promise<void> => {
    const { session, pageIds } = req.body;
    if (!session || !Array.isArray(pageIds)) {
      res.status(400).json({ error: 'Body inválido. Se esperan: session (string) y pageIds (array)' });
      return;
    }
    try {
      await this.authService.confirmPages(session, pageIds);
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  };

  /**
   * GET /meta/accounts?brandId=xxx
   * Lista las cuentas Meta conectadas de una marca con estado del token.
   */
  public getAccounts = async (req: Request, res: Response): Promise<void> => {
    const { brandId } = req.query;

    if (!brandId || typeof brandId !== 'string') {
      res.status(400).json({ error: 'Falta el parámetro brandId' });
      return;
    }

    try {
      const accounts = await MetaAccountRepository.findByBrand(brandId);
      const now = Date.now();

      const result = accounts.map((acc: any) => ({
        id: acc.id,
        page_id: acc.page_id,
        page_name: acc.page_name,
        ig_account_id: acc.ig_account_id,
        ig_username: acc.ig_username,
        ad_account_id: acc.ad_account_id,
        last_synced_at: acc.last_synced_at,
        connected_at: acc.connected_at,
        token_status: !acc.page_token_expires_at
          ? 'unknown'
          : acc.page_token_expires_at.getTime() - now < 0
          ? 'expired'
          : acc.page_token_expires_at.getTime() - now < 7 * 24 * 60 * 60 * 1000
          ? 'expiring_soon'
          : 'valid',
        token_expires_at: acc.page_token_expires_at,
      }));

      res.json({ brandId, accounts: result });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  };

  /**
   * DELETE /meta/accounts/:accountId
   * Desconecta una cuenta Meta de una marca.
   */
  public deleteAccount = async (req: Request, res: Response): Promise<void> => {
    const { accountId } = req.params as { accountId: string };

    try {
      await MetaAccountRepository.delete(accountId);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  };
}
