import axios from 'axios';
import { logger } from '../../core/utils/logger';
import { GoogleAuthService } from '../google/google.auth.service';
import { GoogleAuthRepository } from '../google/google.auth.repository';
import { GoogleMetricsTransformer } from './google-metrics.transformer';
import { GoogleMetricsRepository, GoogleMetricsFilters } from './google-metrics.repository';

const GA4_API_BASE = 'https://analyticsdata.googleapis.com/v1beta';

const DIMENSIONS = [
  { name: 'date' },
  { name: 'sessionSource' },
  { name: 'sessionMedium' },
];

// GA4 schema (March 2024): `conversions` was deprecated → `keyEvents`.
const METRICS = [
  { name: 'sessions' },
  { name: 'activeUsers' },
  { name: 'newUsers' },
  { name: 'screenPageViews' },
  { name: 'bounceRate' },
  { name: 'averageSessionDuration' },
  { name: 'keyEvents' },
  { name: 'eventCount' },
  { name: 'totalRevenue' },
];

export class GoogleMetricsService {
  private authService = new GoogleAuthService();

  async syncProperty(propertyId: string, start: string, end: string): Promise<{ synced: number }> {
    const account = await GoogleAuthRepository.findByPropertyId(propertyId);
    if (!account) {
      throw Object.assign(new Error(`No Google account linked to property_id=${propertyId}`), {
        status: 404,
      });
    }

    const accessToken = await this.authService.getValidAccessToken(account.google_user_id);
    const url = `${GA4_API_BASE}/${account.property_id}:runReport`;
    const requestBody = {
      dateRanges: [{ startDate: start, endDate: end }],
      dimensions: DIMENSIONS,
      metrics: METRICS,
    };

    logger.debug(
      `[google-metrics sync] POST ${url} property=${account.property_id} range=${start}..${end}`,
    );

    try {
      const response = await axios.post(url, requestBody, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const rowCount = response.data?.rows?.length ?? 0;
      logger.info(
        `[google-metrics sync] HTTP ${response.status} property=${account.property_id} rows=${rowCount}`,
      );

      const metrics = GoogleMetricsTransformer.transform(
        response.data,
        account.property_id,
        account.client,
      );
      const upserted = await GoogleMetricsRepository.upsertMetrics(metrics);

      logger.info(
        `[google-metrics sync] ${upserted} rows upserted (client="${account.client}", property=${account.property_id})`,
      );

      return { synced: upserted };
    } catch (err: any) {
      const status     = err.response?.status;
      const apiBody    = err.response?.data;
      const apiMessage = apiBody?.error?.message;
      const apiReason  = apiBody?.error?.details?.[0]?.reason;
      logger.error(
        `[google-metrics sync] FAILED google_user_id=${account.google_user_id} ` +
        `property=${account.property_id} status=${status ?? 'n/a'} ` +
        `reason=${apiReason ?? 'n/a'} message="${apiMessage ?? err.message}"`,
      );
      if (apiBody) {
        logger.error(`[google-metrics sync] Full error body: ${JSON.stringify(apiBody)}`);
      }
      const wrapped: any = new Error(apiMessage ?? err.message);
      wrapped.status  = status;
      wrapped.reason  = apiReason;
      wrapped.apiBody = apiBody;
      throw wrapped;
    }
  }

  getMetrics(filters: GoogleMetricsFilters) {
    return GoogleMetricsRepository.getMetrics(filters);
  }

  getSummary(filters: GoogleMetricsFilters) {
    return GoogleMetricsRepository.getSummary(filters);
  }

  getSources(filters: GoogleMetricsFilters) {
    return GoogleMetricsRepository.getSources(filters);
  }
}
