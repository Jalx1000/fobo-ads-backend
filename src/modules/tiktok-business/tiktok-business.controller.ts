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
    res.status(410).json({ error: 'TikTok Ads metrics sync moved to POST /tiktok-business-metrics/sync.' });
  };

  cronDaily = async (_req: Request, res: Response): Promise<void> => {
    res.status(410).json({ error: 'TikTok Ads metrics cron moved to POST /tiktok-business-metrics/cron/daily.' });
  };
}
