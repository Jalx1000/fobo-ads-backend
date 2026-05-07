import { Request, Response } from 'express';
import { logger } from '../../core/utils/logger';
import { TiktokBusinessAuthService } from './tiktok-business.auth.service';

export class TiktokBusinessAuthController {
  private service = new TiktokBusinessAuthService();

  login = async (_req: Request, res: Response): Promise<void> => {
    try {
      res.redirect(this.service.buildAuthorizeUrl());
    } catch (e: any) {
      logger.error(`TiktokBusinessAuthController.login: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  callback = async (req: Request, res: Response): Promise<void> => {
    try {
      const code = req.query.code as string | undefined;
      if (!code) {
        res.redirect('/cuentas?tiktok_business_error=missing_code');
        return;
      }

      const result = await this.service.handleCallback(code);
      res.redirect(`/cuentas?tiktok_business_connected=${result.count}`);
    } catch (e: any) {
      logger.error(`TiktokBusinessAuthController.callback: ${e.message}`);
      res.redirect(`/cuentas?tiktok_business_error=${encodeURIComponent(e.message)}`);
    }
  };
}
