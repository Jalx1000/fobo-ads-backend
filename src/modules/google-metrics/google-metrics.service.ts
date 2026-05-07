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
    const prop = await GoogleAuthRepository.findPropertyByPropertyId(propertyId);
    if (!prop) {
      throw Object.assign(new Error(`No Google account linked to property_id=${propertyId}`), {
        status: 404,
      });
    }
    const account = prop.account;

    const accessToken = await this.authService.getValidAccessToken(account.google_user_id);
    const url = `${GA4_API_BASE}/${prop.property_id}:runReport`;
    const requestBody = {
      dateRanges: [{ startDate: start, endDate: end }],
      dimensions: DIMENSIONS,
      metrics: METRICS,
    };

    logger.debug(
      `[google-metrics sync] POST ${url} property=${prop.property_id} range=${start}..${end}`,
    );

    try {
      const response = await axios.post(url, requestBody, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const rowCount = response.data?.rows?.length ?? 0;
      logger.info(
        `[google-metrics sync] HTTP ${response.status} property=${prop.property_id} rows=${rowCount}`,
      );

      const metrics = GoogleMetricsTransformer.transform(
        response.data,
        prop.property_id,
        account.client,
      );
      const upserted = await GoogleMetricsRepository.upsertMetrics(metrics);

      logger.info(
        `[google-metrics sync] ${upserted} rows upserted (client="${account.client}", property=${prop.property_id})`,
      );

      return { synced: upserted };
    } catch (err: any) {
      const status     = err.response?.status;
      const apiBody    = err.response?.data;
      const apiMessage = apiBody?.error?.message;
      const apiReason  = apiBody?.error?.details?.[0]?.reason;
      logger.error(
        `[google-metrics sync] FAILED google_user_id=${account.google_user_id} ` +
        `property=${prop.property_id} status=${status ?? 'n/a'} ` +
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

  /**
   * Syncs ALL active properties for a given google_user_id.
   * Does not stop on first error — accumulates results and errors.
   */
  async syncAllProperties(
    google_user_id: string,
    start: string,
    end: string,
  ): Promise<{
    synced: number;
    properties: Array<{ property_id: string; synced: number; error?: string }>;
  }> {
    const activeProps = await GoogleAuthRepository.findActiveProperties(google_user_id);

    if (activeProps.length === 0) {
      throw Object.assign(
        new Error(`No active GA4 properties for google_user_id=${google_user_id}`),
        { status: 404 },
      );
    }

    logger.info(
      `[google-metrics sync-all] Syncing ${activeProps.length} active properties for google_user_id=${google_user_id}`,
    );

    let totalSynced = 0;
    const results: Array<{ property_id: string; synced: number; error?: string }> = [];

    for (const prop of activeProps) {
      try {
        const result = await this.syncProperty(prop.property_id, start, end);
        totalSynced += result.synced;
        results.push({ property_id: prop.property_id, synced: result.synced });
      } catch (err: any) {
        logger.error(
          `[google-metrics sync-all] Failed for property=${prop.property_id}: ${err.message}`,
        );
        results.push({ property_id: prop.property_id, synced: 0, error: err.message });
      }
    }

    logger.info(
      `[google-metrics sync-all] Done. total_synced=${totalSynced} properties=${activeProps.length}`,
    );

    return { synced: totalSynced, properties: results };
  }

  async getGeoMetrics(
    propertyId: string,
    start: string,
    end: string,
  ): Promise<Array<{ country: string; country_iso: string; sessions: number; active_users: number; screen_page_views: number; key_events: number }>> {
    const prop = await GoogleAuthRepository.findPropertyByPropertyId(propertyId);
    if (!prop) {
      throw Object.assign(new Error(`No Google account linked to property_id=${propertyId}`), { status: 404 });
    }
    const account = prop.account;
    const accessToken = await this.authService.getValidAccessToken(account.google_user_id);
    const url = `${GA4_API_BASE}/${prop.property_id}:runReport`;
    const requestBody = {
      dateRanges: [{ startDate: start, endDate: end }],
      dimensions: [{ name: 'country' }, { name: 'countryId' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'screenPageViews' },
        { name: 'keyEvents' },
      ],
    };

    logger.debug(`[google-metrics geo] POST ${url} property=${prop.property_id} range=${start}..${end}`);

    try {
      const response = await axios.post(url, requestBody, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const rows: any[] = response.data?.rows ?? [];
      return rows.map((row: any) => ({
        country:           row.dimensionValues[0].value,
        country_iso:       row.dimensionValues[1].value,
        sessions:          Number(row.metricValues[0].value),
        active_users:      Number(row.metricValues[1].value),
        screen_page_views: Number(row.metricValues[2].value),
        key_events:        Number(row.metricValues[3].value),
      }));
    } catch (err: any) {
      const status     = err.response?.status;
      const apiBody    = err.response?.data;
      const apiMessage = apiBody?.error?.message;
      const apiReason  = apiBody?.error?.details?.[0]?.reason;
      logger.error(
        `[google-metrics geo] FAILED google_user_id=${account.google_user_id} ` +
        `property=${prop.property_id} status=${status ?? 'n/a'} ` +
        `reason=${apiReason ?? 'n/a'} message="${apiMessage ?? err.message}"`,
      );
      if (apiBody) {
        logger.error(`[google-metrics geo] Full error body: ${JSON.stringify(apiBody)}`);
      }
      const wrapped: any = new Error(apiMessage ?? err.message);
      wrapped.status  = status;
      wrapped.reason  = apiReason;
      wrapped.apiBody = apiBody;
      throw wrapped;
    }
  }

  async getDeviceMetrics(
    propertyId: string,
    start: string,
    end: string,
  ): Promise<Array<{ device: string; sessions: number; active_users: number; screen_page_views: number }>> {
    const prop = await GoogleAuthRepository.findPropertyByPropertyId(propertyId);
    if (!prop) {
      throw Object.assign(new Error(`No Google account linked to property_id=${propertyId}`), { status: 404 });
    }
    const account = prop.account;
    const accessToken = await this.authService.getValidAccessToken(account.google_user_id);
    const url = `${GA4_API_BASE}/${prop.property_id}:runReport`;
    const requestBody = {
      dateRanges: [{ startDate: start, endDate: end }],
      dimensions: [{ name: 'deviceCategory' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'screenPageViews' },
      ],
    };

    logger.debug(`[google-metrics devices] POST ${url} property=${prop.property_id} range=${start}..${end}`);

    try {
      const response = await axios.post(url, requestBody, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const rows: any[] = response.data?.rows ?? [];
      return rows.map((row: any) => ({
        device:            row.dimensionValues[0].value,
        sessions:          Number(row.metricValues[0].value),
        active_users:      Number(row.metricValues[1].value),
        screen_page_views: Number(row.metricValues[2].value),
      }));
    } catch (err: any) {
      const status     = err.response?.status;
      const apiBody    = err.response?.data;
      const apiMessage = apiBody?.error?.message;
      const apiReason  = apiBody?.error?.details?.[0]?.reason;
      logger.error(
        `[google-metrics devices] FAILED google_user_id=${account.google_user_id} ` +
        `property=${prop.property_id} status=${status ?? 'n/a'} ` +
        `reason=${apiReason ?? 'n/a'} message="${apiMessage ?? err.message}"`,
      );
      if (apiBody) {
        logger.error(`[google-metrics devices] Full error body: ${JSON.stringify(apiBody)}`);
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
