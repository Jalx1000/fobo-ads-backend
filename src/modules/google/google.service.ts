import axios from 'axios';
import { logger } from '../../core/utils/logger';
import { GoogleAuthService } from './google.auth.service';
import { GoogleAuthRepository } from './google.auth.repository';
import { GoogleTransformer } from './google.transformer';
import { GoogleRepository } from './google.repository';

// GA4 Data API v1
// Endpoint: POST https://analyticsdata.googleapis.com/v1beta/{propertyId}:runReport
const GA4_API_BASE = 'https://analyticsdata.googleapis.com/v1beta';

const DIMENSIONS = [
  { name: 'date' },
  { name: 'sessionSource' },
  { name: 'sessionMedium' },
];

// Nota GA4 (marzo 2024): la métrica `conversions` fue deprecada y reemplazada
// por `keyEvents`. Pedirla en un runReport actual hace que toda la query falle.
// Ref: https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema
const METRICS = [
  { name: 'sessions' },
  { name: 'activeUsers' },
  { name: 'newUsers' },
  { name: 'screenPageViews' },
  { name: 'bounceRate' },
  { name: 'averageSessionDuration' },
  { name: 'keyEvents' },        // antes: conversions
  { name: 'eventCount' },       // nuevo: "Número de eventos" del dashboard GA
  { name: 'totalRevenue' },
];

export class GoogleService {
  private authService = new GoogleAuthService();

  async syncClient(client: string, start: string, end: string): Promise<{ synced: number }> {
    const accounts = await GoogleAuthRepository.findByClient(client);

    if (accounts.length === 0) {
      logger.warn(`Google Analytics sync: no accounts found for client=${client}`);
      return { synced: 0 };
    }

    let totalSynced = 0;

    for (const account of accounts) {
      if (!account.property_id) {
        logger.warn(
          `Google Analytics sync: skipping google_user_id=${account.google_user_id} — no property_id configured`,
        );
        continue;
      }

      try {
        const accessToken = await this.authService.getValidAccessToken(account.google_user_id);

        const url = `${GA4_API_BASE}/${account.property_id}:runReport`;
        const requestBody = {
          dateRanges: [{ startDate: start, endDate: end }],
          dimensions: DIMENSIONS,
          metrics: METRICS,
        };

        logger.debug(
          `[GA4 sync] POST ${url} property=${account.property_id} ` +
          `range=${start}..${end} body=${JSON.stringify(requestBody)}`,
        );

        const response = await axios.post(url, requestBody, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        const rowCount = response.data?.rows?.length ?? 0;
        logger.info(
          `[GA4 sync] HTTP ${response.status} property=${account.property_id} rows=${rowCount}`,
        );

        const metrics = GoogleTransformer.transform(response.data, account.property_id, account.client);
        const upserted = await GoogleRepository.upsertMetrics(metrics);
        totalSynced += upserted;

        logger.info(
          `Google Analytics sync: ${upserted} metrics upserted for client="${client}", property=${account.property_id}`,
        );
      } catch (err: any) {
        const status = err.response?.status;
        const apiBody = err.response?.data;
        const apiMessage = apiBody?.error?.message;
        const apiReason  = apiBody?.error?.details?.[0]?.reason;
        logger.error(
          `[GA4 sync] FAILED google_user_id=${account.google_user_id} ` +
          `property=${account.property_id} status=${status ?? 'n/a'} ` +
          `reason=${apiReason ?? 'n/a'} message="${apiMessage ?? err.message}"`,
        );
        if (apiBody) {
          logger.error(`[GA4 sync] Full error body: ${JSON.stringify(apiBody)}`);
        }
        // Re-throw para que el controller pueda devolver el detalle al cliente
        const wrapped: any = new Error(apiMessage ?? err.message);
        wrapped.status = status;
        wrapped.reason = apiReason;
        wrapped.apiBody = apiBody;
        throw wrapped;
      }
    }

    return { synced: totalSynced };
  }
}
