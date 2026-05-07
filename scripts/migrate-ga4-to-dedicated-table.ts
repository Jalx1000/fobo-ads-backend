/**
 * One-shot migration: move legacy GA4 rows from `metrics` to `google_analytics_metrics`.
 *
 * Mantenido en el repo como referencia histórica. Es idempotente (upsert + count
 * validation antes del delete).
 *
 * Uso:
 *   npx ts-node scripts/migrate-ga4-to-dedicated-table.ts
 */
import { prisma } from '../src/core/database/prisma.service';
import { logger } from '../src/core/utils/logger';

async function main() {
  // 1. Read all GA4 rows from Metric
  const legacy = await prisma.metric.findMany({
    where: { platform: 'google_analytics' },
  });
  logger.info(`[GA4 migration] found ${legacy.length} legacy rows in metrics`);

  // Backup snapshot of first 10 rows for traceability
  if (legacy.length > 0) {
    logger.info(`[GA4 migration] backup sample (first 10): ${JSON.stringify(legacy.slice(0, 10))}`);
  }

  if (legacy.length === 0) {
    logger.info('[GA4 migration] nothing to migrate — done');
    return;
  }

  // 2. Inverse mapping → native GA schema
  const transformed = legacy.map((m) => ({
    property_id:           m.source,
    client:                m.client,
    date:                  m.date,
    session_source:        m.campaign ?? '',
    session_medium:        m.adset    ?? '',
    sessions:              m.clicks,
    active_users:          m.reach,
    new_users:             m.engagements,
    screen_page_views:     m.impressions,
    bounce_rate:           m.ctr,
    avg_session_duration:  m.cost_per_result,
    key_events:            m.conversions,
    event_count:           m.cpm,
    total_revenue:         m.spend,
  }));

  // 3. Idempotent upsert
  let inserted = 0;
  for (const row of transformed) {
    await prisma.googleAnalyticsMetric.upsert({
      where: {
        ga_metric_unique: {
          property_id:    row.property_id,
          date:           row.date,
          session_source: row.session_source,
          session_medium: row.session_medium,
        },
      },
      create: row,
      update: row,
    });
    inserted++;
  }
  logger.info(`[GA4 migration] upserted ${inserted} rows into google_analytics_metrics`);

  // 4. Validation gate
  const finalCount = await prisma.googleAnalyticsMetric.count();
  if (finalCount < legacy.length) {
    logger.error(
      `[GA4 migration] ABORT: final count ${finalCount} < legacy ${legacy.length} — NOT deleting from metrics`,
    );
    process.exit(1);
  }
  logger.info(`[GA4 migration] validation OK: google_analytics_metrics=${finalCount} >= legacy=${legacy.length}`);

  // 5. Delete legacy rows
  const { count: deleted } = await prisma.metric.deleteMany({
    where: { platform: 'google_analytics' },
  });
  logger.info(`[GA4 migration] deleted ${deleted} legacy rows from metrics`);
}

main()
  .then(() => process.exit(0))
  .catch((err: any) => {
    logger.error(`[GA4 migration] FAILED: ${err.message}`);
    process.exit(1);
  });
