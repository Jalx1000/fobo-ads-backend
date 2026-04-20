import { Request, Response } from 'express';
import { MetaService } from './meta.service';
import { logger } from '../../core/utils/logger';

export class MetaController {
  private metaService: MetaService;

  constructor() {
    this.metaService = new MetaService();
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

      const result = await this.metaService.syncMetrics(start as string, end as string);
      
      res.status(200).json(result);
    } catch (error: any) {
      let message = 'Internal Server Error';
      let status = 500;

      try {
        status = error.response?.status || 500;
        message = String(error.response?.data?.error?.message || error.message || 'Unknown Error');
      } catch (e) {
        message = 'Error parsing failure message';
      }
      
      logger.error(`Error in MetaController.getMetrics: ${message}`);
      
      res.status(status).send({ error: message }); // Use .send instead of .json to be safer
    }
  };
}
