import { Prisma } from '@prisma/client';
import { prisma } from '../../core/database/prisma.service';

export interface ReportGoalInput {
  budget?: number;
  leads?: number;
  impressions?: number;
  reach?: number;
  interactions?: number;
  tiktok_views?: number;
  tiktok_followers?: number;
  tiktok_ads_leads?: number;
  tiktok_ads_impressions?: number;
}

const DEFAULT_CONVERSION_TYPES = [
  'lead',
  'onsite_conversion.lead_grouped',
  'onsite_conversion.messaging_conversation_started',
  'onsite_conversion.messaging_conversation_started_7d',
];


export const ReportsRepository = {
  // ── Goals ──────────────────────────────────────────────────────────────────

  async upsertGoal(brandId: string, period: string, data: ReportGoalInput) {
    return prisma.reportGoal.upsert({
      where: { brandId_period: { brandId, period } },
      create: { brandId, period, ...data },
      update: data,
    });
  },

  async getGoal(brandId: string, period: string) {
    return prisma.reportGoal.findUnique({
      where: { brandId_period: { brandId, period } },
    });
  },

  // ── Analysis (IA cache) ────────────────────────────────────────────────────

  async upsertAnalysis(brandId: string, period: string, section: string, content: string, dataHash: string) {
    return prisma.reportAnalysis.upsert({
      where: { brandId_period_section: { brandId, period, section } },
      create: { brandId, period, section, content, data_hash: dataHash, generated_at: new Date() },
      update: { content, data_hash: dataHash, generated_at: new Date() },
    });
  },

  async getAnalyses(brandId: string, period: string) {
    const rows = await prisma.reportAnalysis.findMany({ where: { brandId, period } });
    return Object.fromEntries(rows.map((r) => [r.section, r.content])) as Record<string, string>;
  },

  // ── Meta Ads ───────────────────────────────────────────────────────────────

  async getMetaConversionTypes(brandId: string): Promise<string[]> {
    const cfg = await prisma.brandReportConfig.findUnique({
      where: { brandId },
      select: { conversion_action_types: true },
    });
    if (!cfg?.conversion_action_types) return DEFAULT_CONVERSION_TYPES;
    const types = cfg.conversion_action_types as string[];
    return Array.isArray(types) && types.length > 0 ? types : DEFAULT_CONVERSION_TYPES;
  },

  async getMetaKpis(brandId: string, dateStart: string, dateEnd: string, convTypes?: string[]) {
    const types = convTypes ?? DEFAULT_CONVERSION_TYPES;
    const typeArr = Prisma.sql`ARRAY[${Prisma.join(types.map(t => Prisma.sql`${t}::text`))}]`;

    const result = await prisma.$queryRaw<
      { spend: number; impressions: number; reach: number; clicks: number; conversions: number; engagements: number }[]
    >`
      SELECT
        COALESCE(SUM(spend), 0)::float                                         AS spend,
        COALESCE(SUM(impressions), 0)::int                                     AS impressions,
        COALESCE(SUM(reach), 0)::int                                           AS reach,
        COALESCE(SUM(clicks), 0)::int                                          AS clicks,
        COALESCE(SUM(engagements), 0)::int                                     AS engagements,
        COALESCE(
          SUM(
            COALESCE(
              (SELECT SUM((elem->>'value')::float)
               FROM jsonb_array_elements(COALESCE(actions_json, '[]'::jsonb)) AS elem
               WHERE elem->>'action_type' = ANY(${typeArr})),
              0
            )
          )::int,
          SUM(conversions)::int
        )                                                                       AS conversions
      FROM meta_metrics
      WHERE "brandId" = ${brandId}
        AND date >= ${dateStart}
        AND date <= ${dateEnd}
    `;
    return result[0];
  },

  async getMetaMonthly(brandId: string, dateStart: string, dateEnd: string, convTypes?: string[]) {
    const types = convTypes ?? DEFAULT_CONVERSION_TYPES;
    const typeArr = Prisma.sql`ARRAY[${Prisma.join(types.map(t => Prisma.sql`${t}::text`))}]`;

    return prisma.$queryRaw<
      { month: string; spend: number; conversions: number; impressions: number; reach: number; clicks: number }[]
    >`
      SELECT
        LEFT(date, 7)                AS month,
        SUM(spend)::float            AS spend,
        SUM(impressions)::int        AS impressions,
        SUM(reach)::int              AS reach,
        SUM(clicks)::int             AS clicks,
        COALESCE(
          SUM(
            COALESCE(
              (SELECT SUM((elem->>'value')::float)
               FROM jsonb_array_elements(COALESCE(actions_json, '[]'::jsonb)) AS elem
               WHERE elem->>'action_type' = ANY(${typeArr})),
              0
            )
          )::int,
          SUM(conversions)::int
        )                            AS conversions
      FROM meta_metrics
      WHERE "brandId" = ${brandId}
        AND date >= ${dateStart}
        AND date <= ${dateEnd}
      GROUP BY LEFT(date, 7)
      ORDER BY month
    `;
  },

  async getMetaTopAds(brandId: string, dateStart: string, dateEnd: string, convTypes?: string[], limit = 5) {
    const types = convTypes ?? DEFAULT_CONVERSION_TYPES;
    const typeArr = Prisma.sql`ARRAY[${Prisma.join(types.map(t => Prisma.sql`${t}::text`))}]`;
    const lim = Prisma.sql`${limit}`;

    return prisma.$queryRaw<
      { ad: string; ad_id: string; campaign: string; spend: number; conversions: number; impressions: number; reach: number; image_url: string | null }[]
    >`
      SELECT
        ad,
        ad_id,
        campaign,
        SUM(spend)::float            AS spend,
        SUM(impressions)::int        AS impressions,
        SUM(reach)::int              AS reach,
        MAX(image_url)               AS image_url,
        COALESCE(
          SUM(
            COALESCE(
              (SELECT SUM((elem->>'value')::float)
               FROM jsonb_array_elements(COALESCE(actions_json, '[]'::jsonb)) AS elem
               WHERE elem->>'action_type' = ANY(${typeArr})),
              0
            )
          )::int,
          SUM(conversions)::int
        )                            AS conversions
      FROM meta_metrics
      WHERE "brandId" = ${brandId}
        AND date >= ${dateStart}
        AND date <= ${dateEnd}
        AND ad IS NOT NULL
        AND ad_id IS NOT NULL
      GROUP BY ad, ad_id, campaign
      ORDER BY conversions DESC, spend DESC
      LIMIT ${lim}
    `;
  },

  // ── TikTok Orgánico ────────────────────────────────────────────────────────

  async getTiktokOrganic(brandId: string, dateStart: string, dateEnd: string) {
    return prisma.$queryRaw<
      { date: string; follower_count: number; likes_count: number; video_count: number }[]
    >`
      SELECT s.date, s.follower_count, s.likes_count, s.video_count
      FROM tiktok_daily_snapshots s
      JOIN tiktok_accounts a ON a.open_id = s.open_id
      WHERE a."brandId" = ${brandId}
        AND s.date >= ${dateStart}
        AND s.date <= ${dateEnd}
      ORDER BY s.date
    `;
  },

  async getTiktokOrgFollowersRange(brandId: string, dateStart: string, dateEnd: string) {
    const rows = await prisma.$queryRaw<{ val: number }[]>`
      SELECT s.follower_count AS val
      FROM tiktok_daily_snapshots s
      JOIN tiktok_accounts a ON a.open_id = s.open_id
      WHERE a."brandId" = ${brandId}
        AND s.date >= ${dateStart}
        AND s.date <= ${dateEnd}
      ORDER BY s.date ASC LIMIT 1
    `;
    const rowsEnd = await prisma.$queryRaw<{ val: number }[]>`
      SELECT s.follower_count AS val
      FROM tiktok_daily_snapshots s
      JOIN tiktok_accounts a ON a.open_id = s.open_id
      WHERE a."brandId" = ${brandId}
        AND s.date >= ${dateStart}
        AND s.date <= ${dateEnd}
      ORDER BY s.date DESC LIMIT 1
    `;
    return { start: rows[0]?.val ?? 0, end: rowsEnd[0]?.val ?? 0 };
  },

  async getTiktokTopVideos(brandId: string, dateStart: string, dateEnd: string, limit = 3) {
    const brand = await prisma.brand.findUnique({ where: { id: brandId }, select: { slug: true, name: true } });
    if (!brand) return [];
    return prisma.$queryRaw<
      { id: string; title: string; image_url: string | null; impressions: number; reach: number; engagements: number; published_at: Date }[]
    >`
      SELECT id, title, image_url, impressions, reach, engagements, published_at
      FROM posts
      WHERE (client = ${brand.slug} OR client = ${brand.name})
        AND source = 'tiktok'
        AND published_at >= ${dateStart}::date
        AND published_at <= ${dateEnd}::date
      ORDER BY impressions DESC
      LIMIT ${limit}
    `;
  },

  // ── TikTok Orgánico — current snapshot fallback ────────────────────────────

  async getTiktokCurrentSnapshot(brandId: string) {
    const rows = await prisma.$queryRaw<
      { follower_count: number; likes_count: number; video_count: number; display_name: string | null }[]
    >`
      SELECT follower_count, likes_count, video_count, display_name
      FROM tiktok_accounts
      WHERE "brandId" = ${brandId}
      ORDER BY "updated_at" DESC
      LIMIT 1
    `;
    return rows[0] ?? null;
  },

  // ── TikTok Ads ─────────────────────────────────────────────────────────────

  async getTiktokAdsKpis(brandId: string, dateStart: string, dateEnd: string) {
    const result = await prisma.$queryRaw<
      { spend: number; impressions: number; reach: number; clicks: number; conversions: number; engagements: number;
        video_plays: number; video_watched_2s: number; video_watched_6s: number;
        video_views_p100: number; average_video_play: number;
        frequency: number; profile_visits: number; followers_gained: number;
        likes: number; comments: number; shares: number; }[]
    >`
      SELECT
        COALESCE(SUM(m.spend), 0)::float            AS spend,
        COALESCE(SUM(m.impressions), 0)::int         AS impressions,
        COALESCE(SUM(m.reach), 0)::int               AS reach,
        COALESCE(SUM(m.clicks), 0)::int              AS clicks,
        COALESCE(SUM(m.conversions), 0)::int         AS conversions,
        COALESCE(SUM(m.engagements), 0)::int         AS engagements,
        COALESCE(SUM(m.video_plays), 0)::int         AS video_plays,
        COALESCE(SUM(m.video_watched_2s), 0)::int    AS video_watched_2s,
        COALESCE(SUM(m.video_watched_6s), 0)::int    AS video_watched_6s,
        COALESCE(SUM(m.video_views_p100), 0)::int    AS video_views_p100,
        COALESCE(AVG(NULLIF(m.average_video_play,0)),0)::float AS average_video_play,
        COALESCE(AVG(NULLIF(m.frequency,0)),0)::float          AS frequency,
        COALESCE(SUM(m.profile_visits), 0)::int      AS profile_visits,
        COALESCE(SUM(m.followers_gained), 0)::int    AS followers_gained,
        COALESCE(SUM(m.likes), 0)::int               AS likes,
        COALESCE(SUM(m.comments), 0)::int            AS comments,
        COALESCE(SUM(m.shares), 0)::int              AS shares
      FROM tiktok_business_metrics m
      JOIN tiktok_business_accounts a ON a.advertiser_id = m.client
      WHERE a."brandId" = ${brandId}
        AND m.date >= ${dateStart}
        AND m.date <= ${dateEnd}
    `;
    return result[0] ?? null;
  },

  async getTiktokAdsDemographics(brandId: string, dateStart: string, dateEnd: string) {
    const rows = await prisma.$queryRaw<
      { dimension: string; value: string; impressions: number; spend: number; conversions: number }[]
    >`
      SELECT d.dimension, d.value,
        SUM(d.impressions)::int AS impressions,
        SUM(d.spend)::float     AS spend,
        SUM(d.conversions)::int AS conversions
      FROM tiktok_business_demographics d
      JOIN tiktok_business_accounts a ON a.advertiser_id = d.advertiser_id
      WHERE a."brandId" = ${brandId}
        AND d.date >= ${dateStart}
        AND d.date <= ${dateEnd}
      GROUP BY d.dimension, d.value
      ORDER BY d.dimension, impressions DESC
    `;

    const age     = rows.filter(r => r.dimension === 'age');
    const gender  = rows.filter(r => r.dimension === 'gender');
    const country = rows.filter(r => r.dimension === 'country').slice(0, 5);
    return { age, gender, country };
  },

  async getTiktokAdsTopAds(brandId: string, dateStart: string, dateEnd: string, limit = 5) {
    return prisma.$queryRaw<
      { ad: string; ad_id: string; campaign: string; spend: number; conversions: number; impressions: number; reach: number; image_url: string | null; objective: string | null }[]
    >`
      SELECT
        m.ad,
        m.ad_id,
        m.campaign,
        MAX(m.objective)          AS objective,
        SUM(m.spend)::float       AS spend,
        SUM(m.conversions)::int   AS conversions,
        SUM(m.impressions)::int   AS impressions,
        SUM(m.reach)::int         AS reach,
        MAX(m.image_url)          AS image_url
      FROM tiktok_business_metrics m
      JOIN tiktok_business_accounts a ON a.advertiser_id = m.client
      WHERE a."brandId" = ${brandId}
        AND m.date >= ${dateStart}
        AND m.date <= ${dateEnd}
        AND m.ad IS NOT NULL
      GROUP BY m.ad, m.ad_id, m.campaign
      ORDER BY SUM(m.impressions) DESC, SUM(m.spend) DESC
      LIMIT ${limit}
    `;
  },
};
