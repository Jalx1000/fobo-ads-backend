import { Request, Response } from 'express';
import { MetricsGeoService } from './metrics.geo.service';
import { logger } from '../../core/utils/logger';

export class MetricsGeoController {
  private geoService: MetricsGeoService;

  constructor() {
    this.geoService = new MetricsGeoService();
  }

  /**
   * GET /metrics/geo
   * Query params: client, source, device, start, end
   * Returns metrics aggregated by country (ISO 3166-1 alpha-2).
   */
  public getByCountry = async (req: Request, res: Response): Promise<void> => {
    try {
      const { client, source, device, start, end } = req.query;

      const result = await this.geoService.getByCountry({
        client: client as string | undefined,
        source: source as string | undefined,
        device: device as string | undefined,
        startDate: start as string | undefined,
        endDate: end as string | undefined,
      });

      res.status(200).json(result);
    } catch (error: any) {
      logger.error(`MetricsGeoController.getByCountry: ${error.message}`);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };

  /**
   * GET /metrics/devices
   * Query params: client, source, start, end
   * Returns metrics aggregated by device_platform.
   */
  public getByDevice = async (req: Request, res: Response): Promise<void> => {
    try {
      const { client, source, start, end } = req.query;

      const result = await this.geoService.getByDevice({
        client: client as string | undefined,
        source: source as string | undefined,
        startDate: start as string | undefined,
        endDate: end as string | undefined,
      });

      res.status(200).json(result);
    } catch (error: any) {
      logger.error(`MetricsGeoController.getByDevice: ${error.message}`);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };
}
