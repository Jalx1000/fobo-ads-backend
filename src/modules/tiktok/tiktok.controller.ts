import { Request, Response } from 'express';
import { TiktokService } from './tiktok.service';
import { logger } from '../../core/utils/logger';

export class TiktokController {
  private tiktokService: TiktokService;

  constructor() {
    this.tiktokService = new TiktokService();
  }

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
