import { Request, Response } from 'express';
import { logger } from '../../core/utils/logger';
import { TiktokBusinessReportingService } from './tiktok-business.reporting.service';

export class TiktokBusinessController {
  private service = new TiktokBusinessReportingService();

  accounts = async (_req: Request, res: Response): Promise<void> => {
    try {
      res.json(await this.service.listAccounts());
    } catch (e: any) {
      logger.error(`TiktokBusinessController.accounts: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  sync = async (req: Request, res: Response): Promise<void> => {
    try {
      const { accountId, brandId, start, end } = req.body || {};
      const result = await this.service.sync({ accountId, brandId, start, end });
      res.json(result);
    } catch (e: any) {
      logger.error(`TiktokBusinessController.sync: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  cronDaily = async (_req: Request, res: Response): Promise<void> => {
    try {
      res.json(await this.service.cronDaily());
    } catch (e: any) {
      logger.error(`TiktokBusinessController.cronDaily: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };
}
