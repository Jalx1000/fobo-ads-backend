import { Request, Response } from 'express';
import { ReportsService } from './reports.service';
import { generateReportAnalysis } from './reports.ai';
import { prisma } from '../../core/database/prisma.service';
import { logger } from '../../core/utils/logger';

function queryStr(val: unknown): string | undefined {
  if (Array.isArray(val)) return String(val[0]);
  if (typeof val === 'string') return val;
  return undefined;
}

function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const ReportsController = {
  // GET /reports/:brandId?period=YYYY-MM
  async getReport(req: Request, res: Response) {
    const brandId = req.params['brandId'] as string;
    const period = queryStr(req.query.period) ?? currentPeriod();

    try {
      const report = await ReportsService.getReport(brandId, period);
      res.json(report);
    } catch (err: any) {
      logger.error('[ReportsController] getReport error', { err: err.message, brandId, period });
      res.status(500).json({ error: 'Error al generar el informe' });
    }
  },

  // GET /reports/:brandId/goals?period=YYYY-MM
  async getGoals(req: Request, res: Response) {
    const brandId = req.params['brandId'] as string;
    const period = queryStr(req.query.period);
    if (!period) return res.status(400).json({ error: 'Se requiere ?period=YYYY-MM' });

    try {
      const goal = await ReportsService.getGoal(brandId, period);
      res.json(goal ?? {});
    } catch (err: any) {
      logger.error('[ReportsController] getGoals error', { err: err.message });
      res.status(500).json({ error: 'Error al obtener metas' });
    }
  },

  // POST /reports/:brandId/goals
  async saveGoals(req: Request, res: Response) {
    const brandId = req.params['brandId'] as string;
    const { period, ...data }: { period: string; [k: string]: any } = req.body;
    if (!period) return res.status(400).json({ error: 'Se requiere period en el body' });

    try {
      const goal = await ReportsService.saveGoal(brandId, period, data);
      res.json(goal);
    } catch (err: any) {
      logger.error('[ReportsController] saveGoals error', { err: err.message });
      res.status(500).json({ error: 'Error al guardar metas' });
    }
  },

  // POST /reports/:brandId/analyze?period=YYYY-MM
  async analyze(req: Request, res: Response) {
    const brandId = req.params['brandId'] as string;
    const period = queryStr(req.query.period) ?? (() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    })();

    try {
      const [report, brand] = await Promise.all([
        ReportsService.getReport(brandId, period),
        prisma.brand.findUnique({ where: { id: brandId }, select: { name: true } }),
      ]);

      const dataHash = ReportsService.buildDataHash({ meta: report.meta, tiktokOrganic: report.tiktokOrganic, tiktokAds: report.tiktokAds });

      const analyses = await generateReportAnalysis({
        period,
        brandName: brand?.name ?? brandId,
        meta: report.meta,
        tiktokOrganic: report.tiktokOrganic,
        tiktokAds: report.tiktokAds,
        goals: report.goals as Record<string, number> | null,
      });

      await Promise.all(
        Object.entries(analyses).map(([section, content]) =>
          ReportsService.saveAnalysis(brandId, period, section, content, dataHash)
        )
      );

      res.json({ ok: true, sections: Object.keys(analyses) });
    } catch (err: any) {
      logger.error('[ReportsController] analyze error', { err: err.message });
      res.status(500).json({ error: 'Error al generar análisis IA' });
    }
  },
};
