import { Request, Response } from 'express';
import { GoogleMetricsService } from './google-metrics.service';
import { logger } from '../../core/utils/logger';

export class GoogleMetricsController {
  private service = new GoogleMetricsService();

  private parseFilters(req: Request) {
    return {
      property_id: typeof req.query.property_id === 'string' ? req.query.property_id : undefined,
      client:      typeof req.query.client      === 'string' ? req.query.client      : undefined,
      startDate:   typeof req.query.start       === 'string' ? req.query.start       : undefined,
      endDate:     typeof req.query.end         === 'string' ? req.query.end         : undefined,
    };
  }

  public getMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const data = await this.service.getMetrics(this.parseFilters(req));
      res.status(200).json(data);
    } catch (err: any) {
      logger.error(`[google-metrics] getMetrics failed: ${err.message}`);
      res.status(500).json({ error: err.message });
    }
  };

  public getSummary = async (req: Request, res: Response): Promise<void> => {
    try {
      const data = await this.service.getSummary(this.parseFilters(req));
      res.status(200).json(data);
    } catch (err: any) {
      logger.error(`[google-metrics] getSummary failed: ${err.message}`);
      res.status(500).json({ error: err.message });
    }
  };

  public getSources = async (req: Request, res: Response): Promise<void> => {
    try {
      const data = await this.service.getSources(this.parseFilters(req));
      res.status(200).json(data);
    } catch (err: any) {
      logger.error(`[google-metrics] getSources failed: ${err.message}`);
      res.status(500).json({ error: err.message });
    }
  };

  public getGeoMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const property_id = typeof req.query.property_id === 'string' ? req.query.property_id : undefined;
      if (!property_id) {
        res.status(400).json({ error: 'Missing required query param: property_id' });
        return;
      }
      const today = new Date();
      const thirtyDaysAgo = new Date(today);
      thirtyDaysAgo.setDate(today.getDate() - 30);
      const fmt = (d: Date) => d.toISOString().slice(0, 10);
      const start = typeof req.query.start === 'string' ? req.query.start : fmt(thirtyDaysAgo);
      const end   = typeof req.query.end   === 'string' ? req.query.end   : fmt(today);

      const data = await this.service.getGeoMetrics(property_id, start, end);
      res.status(200).json(data);
    } catch (err: any) {
      logger.error(`[google-metrics] getGeoMetrics failed: ${err.message}`);
      res.status(err.status === 403 ? 403 : err.status === 404 ? 404 : 500).json({
        error: err.message,
        reason: err.reason ?? null,
        google_error: err.apiBody?.error ?? null,
      });
    }
  };

  public getDeviceMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const property_id = typeof req.query.property_id === 'string' ? req.query.property_id : undefined;
      if (!property_id) {
        res.status(400).json({ error: 'Missing required query param: property_id' });
        return;
      }
      const today = new Date();
      const thirtyDaysAgo = new Date(today);
      thirtyDaysAgo.setDate(today.getDate() - 30);
      const fmt = (d: Date) => d.toISOString().slice(0, 10);
      const start = typeof req.query.start === 'string' ? req.query.start : fmt(thirtyDaysAgo);
      const end   = typeof req.query.end   === 'string' ? req.query.end   : fmt(today);

      const data = await this.service.getDeviceMetrics(property_id, start, end);
      res.status(200).json(data);
    } catch (err: any) {
      logger.error(`[google-metrics] getDeviceMetrics failed: ${err.message}`);
      res.status(err.status === 403 ? 403 : err.status === 404 ? 404 : 500).json({
        error: err.message,
        reason: err.reason ?? null,
        google_error: err.apiBody?.error ?? null,
      });
    }
  };

  public sync = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = typeof req.query.google_user_id === 'string' ? req.query.google_user_id : undefined;
      const property_id    = typeof req.query.property_id    === 'string' ? req.query.property_id    : undefined;
      const start          = typeof req.query.start          === 'string' ? req.query.start          : undefined;
      const end            = typeof req.query.end            === 'string' ? req.query.end            : undefined;

      if (!start || !end) {
        res.status(400).json({ error: 'Missing required query params: start, end' });
        return;
      }

      if (google_user_id) {
        // Sync ALL active properties for this account
        const result = await this.service.syncAllProperties(google_user_id, start, end);
        res.status(200).json({ success: true, ...result });
      } else if (property_id) {
        // Sync a single property (backward compat)
        const result = await this.service.syncProperty(property_id, start, end);
        res.status(200).json({ success: true, ...result });
      } else {
        res.status(400).json({ error: 'Missing required query param: google_user_id or property_id' });
      }
    } catch (err: any) {
      logger.error(`[google-metrics] sync failed: ${err.message}`);
      res.status(err.status === 403 ? 403 : err.status === 404 ? 404 : 500).json({
        error: err.message,
        reason: err.reason ?? null,
        google_error: err.apiBody?.error ?? null,
      });
    }
  };
}
