import { Request, Response } from 'express';
import { TiktokService } from './tiktok.service';
import { logger } from '../../core/utils/logger';

export class TiktokController {
  private tiktokService: TiktokService;

  constructor() {
    this.tiktokService = new TiktokService();
  }

  /**
   * Sincroniza métricas de TikTok Ads (Marketing API) usando ?start=&end=.
   */
  public getMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const { start, end } = req.query;
      if (!start || !end) {
        res.status(400).json({ error: 'Missing start or end date query parameters' });
        return;
      }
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
      logger.error(`Error en TiktokController.getMetrics: ${message}`);
      res.status(status).json({ error: message });
    }
  };

  /**
   * Obtiene la lista de cuentas TikTok vinculadas
   */
  public getAccounts = async (req: Request, res: Response): Promise<void> => {
    try {
      const accounts = await this.tiktokService.getTiktokAccounts();
      res.status(200).json(accounts);
    } catch (error: any) {
      logger.error(`Error en TiktokController.getAccounts: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * Obtiene el perfil detallado de una cuenta específica
   */
  public getProfile = async (req: Request, res: Response): Promise<void> => {
    try {
      const { open_id } = req.query;

      if (!open_id) {
        res.status(400).json({ error: 'Falta parámetro open_id' });
        return;
      }

      const profile = await this.tiktokService.fetchUserProfile(open_id as string);
      res.status(200).json(profile);
    } catch (error: any) {
      logger.error(`Error en TiktokController.getProfile: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * Ejecuta la sync diaria de todos los perfiles TikTok vinculados (snapshot + refresh de stats).
   * Pensado para cron externo.
   */
  public runDailyCron = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.tiktokService.runDailyProfileSync();
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error(`Error en TiktokController.runDailyCron: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * Historia de snapshots diarios/mensuales del perfil TikTok.
   */
  public getProfileHistory = async (req: Request, res: Response): Promise<void> => {
    try {
      const { open_id, from, to, granularity } = req.query;
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

      if (!open_id || typeof open_id !== 'string') {
        res.status(400).json({ error: 'Falta parámetro open_id' });
        return;
      }
      if (!from || !to || !dateRegex.test(from as string) || !dateRegex.test(to as string)) {
        res.status(400).json({ error: 'from y to son requeridos (YYYY-MM-DD)' });
        return;
      }

      const g = typeof granularity === 'string' && granularity.toLowerCase() === 'month' ? 'month' : 'day';

      const rows = await this.tiktokService.getProfileHistory({
        open_id,
        from: from as string,
        to: to as string,
        granularity: g,
      });

      res.status(200).json({ open_id, granularity: g, count: rows.length, data: rows });
    } catch (error: any) {
      logger.error(`Error en TiktokController.getProfileHistory: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * Top N anuncios por objetivo (REACH | ENGAGEMENT) en el rango de fechas dado.
   */
  public getTopAds = async (req: Request, res: Response): Promise<void> => {
    try {
      const { objective, start, end, client, limit } = req.query;

      const obj = typeof objective === 'string' ? objective.toUpperCase() : 'REACH';
      if (obj !== 'REACH' && obj !== 'ENGAGEMENT') {
        res.status(400).json({ error: 'objective debe ser REACH o ENGAGEMENT' });
        return;
      }

      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!start || !end || !dateRegex.test(start as string) || !dateRegex.test(end as string)) {
        res.status(400).json({ error: 'start y end son requeridos (YYYY-MM-DD)' });
        return;
      }

      const parsedLimit = limit ? parseInt(limit as string, 10) : undefined;

      const rows = await this.tiktokService.getTopAds({
        objective: obj as 'REACH' | 'ENGAGEMENT',
        start: start as string,
        end: end as string,
        client: typeof client === 'string' && client.length > 0 ? client : undefined,
        limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
      });

      res.status(200).json({ objective: obj, count: rows.length, data: rows });
    } catch (error: any) {
      logger.error(`Error en TiktokController.getTopAds: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  /**
   * Obtiene la lista de videos de una cuenta específica
   */
  public getVideos = async (req: Request, res: Response): Promise<void> => {
    try {
      const { open_id, cursor } = req.query;

      if (!open_id) {
        res.status(400).json({ error: 'Falta parámetro open_id' });
        return;
      }

      const videos = await this.tiktokService.fetchUserVideos(open_id as string, cursor as string);
      res.status(200).json(videos);
    } catch (error: any) {
      logger.error(`Error en TiktokController.getVideos: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };
}
