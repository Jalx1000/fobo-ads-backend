import { Request, Response } from 'express';
import { TiktokService } from './tiktok.service';
import { logger } from '../../core/utils/logger';

export class TiktokController {
  private tiktokService: TiktokService;

  constructor() {
    this.tiktokService = new TiktokService();
  }

  public getMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const { start, end } = req.query;

      if (!start || !end) {
        res.status(400).json({ error: 'Missing start or end date query parameters' });
        return;
      }

      // Validar formato YYYY-MM-DD
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(start as string) || !dateRegex.test(end as string)) {
        res.status(400).json({ error: 'Dates must be in YYYY-MM-DD format' });
        return;
      }

      const result = await this.tiktokService.syncMetrics(start as string, end as string);
      
      res.status(200).json(result);
    } catch (error: any) {
      const status = error.response?.status || 500;
      const message = error.response?.data?.message || error.message || 'Internal Server Error';
      
      logger.error(`Error in TiktokController.getMetrics: ${message}`);
      
      res.status(status).json({ error: message });
    }
  };
}
