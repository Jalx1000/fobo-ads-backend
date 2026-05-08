import { Request, Response } from 'express';
import { AccountsService } from './accounts.service';
import { logger } from '../../core/utils/logger';

export class AccountsController {
  private service = new AccountsService();

  /** GET /accounts?network=&brandId= */
  getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const { network, brandId } = req.query;
      const [accounts, brands] = await Promise.all([
        this.service.getAll({
          network:  network as string | undefined,
          brandId:  brandId as string | undefined,
        }),
        this.service.getAllBrands(),
      ]);
      const metaAdAccounts = !network || network === 'facebook'
        ? await this.service.getMetaAdAccounts().catch(() => [])
        : [];
      res.json({ accounts, brands, metaAdAccounts });
    } catch (e: any) {
      logger.error(`AccountsController.getAll: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  /** POST /accounts/discover — auto-discovery BM */
  discover = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.service.discover();
      res.json(result);
    } catch (e: any) {
      logger.error(`AccountsController.discover: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  };

  /** POST /accounts/:id/assign — body: { brandId } */
  assign = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const { brandId } = req.body;
    if (!brandId) { res.status(400).json({ error: 'Falta brandId en el body' }); return; }
    try {
      await this.service.assign(id, brandId);
      res.json({ success: true });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  };

  /** POST /accounts/:id/unassign */
  unassign = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    try {
      await this.service.unassign(id);
      res.json({ success: true });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  };

  /** POST /accounts/:id/refresh */
  refreshToken = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    try {
      const result = await this.service.refreshToken(id);
      res.json(result);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  };

  /** PATCH /accounts/:id/ad-account — body: { adAccountId } */
  updateMetaAdAccount = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const { adAccountId } = req.body;
    try {
      await this.service.updateMetaAdAccount(id, adAccountId || null);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  };

  /** DELETE /accounts/:id */
  delete = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    try {
      await this.service.delete(id);
      res.json({ success: true });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  };

  /** POST /cron/tokens/refresh */
  cronRefreshTokens = async (req: Request, res: Response): Promise<void> => {
    try {
      const results = await this.service.cronRefreshTokens();
      res.json({ results });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  };
}
