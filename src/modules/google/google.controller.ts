import { Request, Response } from 'express';
import { GoogleService } from './google.service';
import { logger } from '../../core/utils/logger';

export class GoogleController {
  private service = new GoogleService();

  public sync = async (req: Request, res: Response): Promise<void> => {
    try {
      // client puede ser string vacío (cuentas sin cliente asignado) — es válido
      const client = typeof req.query.client === 'string' ? req.query.client : undefined;
      const start  = typeof req.query.start  === 'string' ? req.query.start  : undefined;
      const end    = typeof req.query.end    === 'string' ? req.query.end    : undefined;

      if (client === undefined || !start || !end) {
        res.status(400).json({ error: 'Missing required query params: start, end' });
        return;
      }

      const result = await this.service.syncClient(client, start, end);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error(`Google sync endpoint failed: ${error.message}`);
      // Surface Google API error details so the frontend can guide the user
      // (e.g. SERVICE_DISABLED → show a link to enable the API in GCP).
      res.status(error.status === 403 ? 403 : 500).json({
        error: error.message,
        reason: error.reason ?? null,
        google_error: error.apiBody?.error ?? null,
      });
    }
  };
}
