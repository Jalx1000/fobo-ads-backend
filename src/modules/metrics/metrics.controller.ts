import { Request, Response } from 'express';
import { MetricsService } from './metrics.service';
import { logger } from '../../core/utils/logger';

export class MetricsController {
  private metricsService: MetricsService;

  constructor() {
    this.metricsService = new MetricsService();
  }

  public getReport = async (req: Request, res: Response): Promise<void> => {
    const { brandId, start, end, platform } = req.query;

    if (!brandId || !start || !end) {
      res.status(400).json({ error: 'Faltan parámetros: brandId, start, end' });
      return;
    }

    try {
      const result = await this.metricsService.getSmartReport({
        brandId:  brandId as string,
        start:    start as string,
        end:      end as string,
        platform: platform as string | undefined,
      });
      res.json(result);
    } catch (error: any) {
      logger.error(`MetricsController.getReport: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public getMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const { client, source, platform, start, end } = req.query;

      const filters = {
        client: client as string,
        source: source as string,
        platform: platform as string,
        startDate: start as string,
        endDate: end as string,
      };

      const result = await this.metricsService.getMetrics(filters);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error('Error in MetricsController.getMetrics', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };

  public getSummary = async (req: Request, res: Response): Promise<void> => {
    try {
      const { client, source, platform, start, end } = req.query;

      const filters = {
        client: client as string,
        source: source as string,
        platform: platform as string,
        startDate: start as string,
        endDate: end as string,
      };

      const result = await this.metricsService.getSummary(filters);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error('Error in MetricsController.getSummary', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };

  public getOrganicMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const { client, source, start, end } = req.query;

      const filters = {
        client: client as string,
        source: source as string,
        startDate: start as string,
        endDate: end as string,
      };

      const result = await this.metricsService.getOrganicMetrics(filters);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error('Error in MetricsController.getOrganicMetrics', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };

  public getPosts = async (req: Request, res: Response): Promise<void> => {
    try {
      const { client, source, type, status, start, end, page, limit } = req.query;

      if (!client) {
        res.status(400).json({ error: 'El parámetro client es obligatorio' });
        return;
      }

      const filters = {
        client: client as string,
        source: source as string,
        type: type as string,
        status: status as string,
        startDate: start as string,
        endDate: end as string,
        page: page ? parseInt(page as string, 10) : 1,
        limit: limit ? parseInt(limit as string, 10) : 20,
      };

      const result = await this.metricsService.getPosts(filters);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error('Error in MetricsController.getPosts', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };

  public getClients = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.metricsService.getClients();
      res.status(200).json(result);
    } catch (error: any) {
      logger.error('Error in MetricsController.getClients', error);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };
}
