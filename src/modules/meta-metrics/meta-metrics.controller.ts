import { Request, Response } from 'express';
import { logger } from '../../core/utils/logger';
import { MetaMetricsService } from './meta-metrics.service';

export class MetaMetricsController {
  private service = new MetaMetricsService();

  private filters(req: Request) {
    return {
      brandId: typeof req.query.brandId === 'string' ? req.query.brandId : 'all',
      agency: typeof req.query.agency === 'string' ? req.query.agency : 'all',
      start: typeof req.query.start === 'string' ? req.query.start : '',
      end: typeof req.query.end === 'string' ? req.query.end : '',
      platform: typeof req.query.platform === 'string' ? req.query.platform : 'all',
      device: typeof req.query.device === 'string' ? req.query.device : 'all',
    };
  }

  report = async (req: Request, res: Response): Promise<void> => {
    try {
      const filters = this.filters(req);
      if (!filters.start || !filters.end) {
        res.status(400).json({ error: 'Missing required query params: start, end' });
        return;
      }
      res.json(await this.service.getReport(filters));
    } catch (error: any) {
      logger.error(`[meta-metrics] report failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  geo = async (req: Request, res: Response): Promise<void> => {
    try {
      const filters = this.filters(req);
      if (!filters.start || !filters.end) {
        res.status(400).json({ error: 'Missing required query params: start, end' });
        return;
      }
      res.json(await this.service.getGeo(filters));
    } catch (error: any) {
      logger.error(`[meta-metrics] geo failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  devices = async (req: Request, res: Response): Promise<void> => {
    try {
      const filters = this.filters(req);
      if (!filters.start || !filters.end) {
        res.status(400).json({ error: 'Missing required query params: start, end' });
        return;
      }
      res.json(await this.service.getDevices(filters));
    } catch (error: any) {
      logger.error(`[meta-metrics] devices failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  brands = async (req: Request, res: Response): Promise<void> => {
    try {
      const agency = typeof req.query.agency === 'string' ? req.query.agency : undefined;
      res.json(await this.service.listBrands(agency));
    } catch (error: any) {
      logger.error(`[meta-metrics] brands failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  sync = async (req: Request, res: Response): Promise<void> => {
    try {
      const { brandId, agency, start, end } = req.body || {};
      res.json(await this.service.syncScope({ brandId, agency, start, end }));
    } catch (error: any) {
      logger.error(`[meta-metrics] sync failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };
}
