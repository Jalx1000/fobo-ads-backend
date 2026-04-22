import { Request, Response } from 'express';
import { MetaService } from './meta.service';
import { logger } from '../../core/utils/logger';

export class MetaController {
  private metaService: MetaService;

  constructor() {
    this.metaService = new MetaService();
  }

  /**
   * Sincronización avanzada desde el Business Manager
   * GET /meta/sync/business?start=YYYY-MM-DD&end=YYYY-MM-DD
   */
  public syncBusiness = async (req: Request, res: Response): Promise<void> => {
    try {
      const { start, end } = req.query;

      if (!start || !end) {
        res.status(400).json({ error: 'Faltan parámetros de fecha (start, end)' });
        return;
      }

      // Validar que start no sea mayor que end
      if (new Date(start as string) > new Date(end as string)) {
        res.status(400).json({ error: 'La fecha de inicio (start) no puede ser posterior a la fecha de fin (end)' });
        return;
      }

      const result = await this.metaService.syncBusinessData(start as string, end as string);
      res.status(200).json(result);
    } catch (error: any) {
      const status = error.response?.status || 500;
      const message = error.response?.data?.error?.message || error.message;
      
      logger.error(`🚨 Fallo en MetaController.syncBusiness: ${message}`);
      res.status(status).json({ error: message });
    }
  };

  /**
   * Mantener compatibilidad con el endpoint anterior si es necesario
   */
  public getMetrics = this.syncBusiness;
}
