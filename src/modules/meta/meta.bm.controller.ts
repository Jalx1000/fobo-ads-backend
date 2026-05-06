import { Request, Response } from 'express';
import { MetaBmService } from './meta.bm.service';
import { logger } from '../../core/utils/logger';

export class MetaBmController {
  private bmService = new MetaBmService();

  /** GET /meta/bm/pages — Lista todas las páginas del Business Manager */
  public getPages = async (req: Request, res: Response): Promise<void> => {
    try {
      const pages = await this.bmService.getPages();
      res.json({ total: pages.length, pages });
    } catch (e: any) {
      logger.error(`MetaBmController.getPages: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  /** GET /meta/bm/adaccounts — Lista todas las cuentas publicitarias del BM */
  public getAdAccounts = async (req: Request, res: Response): Promise<void> => {
    try {
      const accounts = await this.bmService.getAdAccounts();
      res.json({ total: accounts.length, accounts });
    } catch (e: any) {
      logger.error(`MetaBmController.getAdAccounts: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  /**
   * POST /meta/bm/assign
   * Body: { brandId, pageId, pageName, igAccountId?, igUsername?, adAccountId? }
   */
  public assign = async (req: Request, res: Response): Promise<void> => {
    const { brandId, pageId, pageName, igAccountId, igUsername, adAccountId } = req.body;

    if (!brandId || !pageId || !pageName) {
      res.status(400).json({ error: 'Faltan campos: brandId, pageId, pageName' });
      return;
    }

    try {
      await this.bmService.assignToBrand({ brandId, pageId, pageName, igAccountId, igUsername, adAccountId });
      res.json({ success: true });
    } catch (e: any) {
      logger.error(`MetaBmController.assign: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };
}
