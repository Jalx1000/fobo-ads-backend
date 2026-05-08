import { Request, Response } from 'express';
import { TiktokBusinessMetricsService } from './tiktok-business-metrics.service';
import { logger } from '../../core/utils/logger';

export class TiktokBusinessMetricsController {
    private service: TiktokBusinessMetricsService;

    constructor() {
        this.service = new TiktokBusinessMetricsService();
    }

    private parseFilters(req: Request) {
        return {
            client: typeof req.query.client === 'string' ? req.query.client : undefined,
            startDate: typeof req.query.start === 'string' ? req.query.start : undefined,
            endDate: typeof req.query.end === 'string' ? req.query.end : undefined,
        };
    }

    public getMetrics = async (req: Request, res: Response): Promise<void> => {
        try {
            res.status(200).json(await this.service.getMetrics(this.parseFilters(req)));
        } catch (error: any) {
            logger.error(`[tiktok-business-metrics] getMetrics failed: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    }

    public getSummary = async (req: Request, res: Response): Promise<void> => {
        try {
            res.status(200).json(await this.service.getSummary(this.parseFilters(req)));
        } catch (error: any) {
            logger.error(`[tiktok-business-metrics] getSummary failed: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    };

    public getDaily = async (req: Request, res: Response): Promise<void> => {
        try {
            res.status(200).json(await this.service.getDaily(this.parseFilters(req)));
        } catch (error: any) {
            logger.error(`[tiktok-business-metrics] getDaily failed: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    };

    public getCampaigns = async (req: Request, res: Response): Promise<void> => {
        try {
            const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
            res.status(200).json(await this.service.getCampaigns(this.parseFilters(req), limit));
        } catch (error: any) {
            logger.error(`[tiktok-business-metrics] getCampaigns failed: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    };

    public sync = async (req: Request, res: Response): Promise<void> => {
        try {
            const { accountId, brandId, start, end } = req.body || {};
            res.status(200).json(await this.service.sync({ accountId, brandId, start, end }));
        } catch (error: any) {
            logger.error(`[tiktok-business-metrics] sync failed: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    };

    public cronDaily = async (_req: Request, res: Response): Promise<void> => {
        try {
            res.status(200).json(await this.service.cronDaily());
        } catch (error: any) {
            logger.error(`[tiktok-business-metrics] cronDaily failed: ${error.message}`);
            res.status(500).json({ error: error.message });
        }
    };
}
