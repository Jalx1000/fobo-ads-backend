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

  getAdsets = async (req: Request, res: Response): Promise<void> => {
    try {
      const filters = this.filters(req);
      const campaign = req.query['campaign'] as string;
      if (!campaign) { res.status(400).json({ error: 'Missing campaign param' }); return; }
      const scope = await (this.service as any).resolveScope({ brandId: filters.brandId, agency: filters.agency });
      res.json(await (require('./meta-metrics.repository').MetaMetricsRepository.getAdsets)(
        campaign,
        { brandIds: scope.brandIds, clients: scope.clients, platform: filters.platform, startDate: filters.start, endDate: filters.end }
      ));
    } catch (error: any) {
      logger.error(`[meta-metrics] getAdsets failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  getAds = async (req: Request, res: Response): Promise<void> => {
    try {
      const filters = this.filters(req);
      const campaign = req.query['campaign'] as string;
      const adset    = req.query['adset']    as string;
      if (!campaign || !adset) { res.status(400).json({ error: 'Missing campaign/adset params' }); return; }
      const scope = await (this.service as any).resolveScope({ brandId: filters.brandId, agency: filters.agency });
      res.json(await (require('./meta-metrics.repository').MetaMetricsRepository.getAds)(
        campaign, adset,
        { brandIds: scope.brandIds, clients: scope.clients, platform: filters.platform, startDate: filters.start, endDate: filters.end }
      ));
    } catch (error: any) {
      logger.error(`[meta-metrics] getAds failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  getConfig = async (req: Request, res: Response): Promise<void> => {
    try {
      const brandId = req.params['brandId'] as string;
      res.json(await this.service.getReportConfig(brandId));
    } catch (error: any) {
      logger.error(`[meta-metrics] getConfig failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  saveConfig = async (req: Request, res: Response): Promise<void> => {
    try {
      const brandId = req.params['brandId'] as string;
      const { conversion_action_types, kpi_cards, layout } = req.body || {};
      res.json(await this.service.saveReportConfig(brandId, { conversion_action_types, kpi_cards, layout }));
    } catch (error: any) {
      logger.error(`[meta-metrics] saveConfig failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  getAvailableActions = async (req: Request, res: Response): Promise<void> => {
    try {
      const brandId = req.params['brandId'] as string;
      const start = req.query['start'] as string | undefined;
      const end   = req.query['end']   as string | undefined;
      res.json(await this.service.getAvailableActions(brandId, start, end));
    } catch (error: any) {
      logger.error(`[meta-metrics] getAvailableActions failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };
}
