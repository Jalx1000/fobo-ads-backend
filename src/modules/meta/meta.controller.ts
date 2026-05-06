import { Request, Response } from 'express';
import { MetaService } from './meta.service';
import { logger } from '../../core/utils/logger';
import { prisma } from '../../core/database/prisma.service';

export class MetaController {
  private metaService: MetaService;

  constructor() {
    this.metaService = new MetaService();
  }

  /**
   * GET /meta/sync?brandId=xxx&start=YYYY-MM-DD&end=YYYY-MM-DD  → sync por marca
   * GET /meta/sync/business?start=YYYY-MM-DD&end=YYYY-MM-DD      → sync global BM (legacy)
   */
  public cronDaily = async (req: Request, res: Response): Promise<void> => {
    try {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const date = yesterday.toISOString().slice(0, 10);

      const brands = await prisma.brand.findMany({
        where: { active: true },
        include: { metaAccounts: true },
      });

      const results: any[] = [];
      for (const brand of brands) {
        const accounts = (brand as any).metaAccounts;
        if (!accounts?.length) continue;
        try {
          const r = await this.metaService.syncBrandData(brand.id, date, date);
          results.push({ brand: brand.name, ...r.summary });
        } catch (e: any) {
          results.push({ brand: brand.name, error: e.message });
        }
      }

      res.json({ date, results });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  public syncBusiness = async (req: Request, res: Response): Promise<void> => {
    const { start, end, brandId } = req.query;

    if (!start || !end) {
      res.status(400).json({ error: 'Faltan parámetros de fecha (start, end)' });
      return;
    }
    if (new Date(start as string) > new Date(end as string)) {
      res.status(400).json({ error: 'start no puede ser posterior a end' });
      return;
    }

    try {
      let result: any;

      if (brandId && typeof brandId === 'string') {
        result = await this.metaService.syncBrandData(brandId, start as string, end as string);
      } else {
        result = await this.metaService.syncBusinessData(start as string, end as string);
      }

      res.status(200).json(result);
    } catch (error: any) {
      const status = error.response?.status || 500;
      const message = error.response?.data?.error?.message || error.message;
      logger.error(`MetaController.syncBusiness: ${message}`);
      res.status(status).json({ error: message });
    }
  };
}
