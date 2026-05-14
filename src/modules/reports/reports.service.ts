import crypto from 'crypto';
import { ReportsRepository, ReportGoalInput } from './reports.repository';
import { logger } from '../../core/utils/logger';
import { config } from '../../core/config/env.config';

function periodToDateRange(period: string): { dateStart: string; dateEnd: string } {
  const [year, month] = period.split('-').map(Number);
  const dateStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const dateEnd = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;
  return { dateStart, dateEnd };
}

function prevPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  const d = new Date(year, month - 2, 1); // month is 1-based, -1 for prev month, -1 for 0-based
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function delta(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100 * 10) / 10;
}

function compliance(actual: number, goal: number): number | null {
  if (!goal) return null;
  return Math.round((actual / goal) * 100 * 10) / 10;
}

function cpl(spend: number, conversions: number): number {
  return conversions > 0 ? Math.round((spend / conversions) * 100) / 100 : 0;
}

function cpm(spend: number, impressions: number): number {
  return impressions > 0 ? Math.round((spend / impressions) * 1000 * 100) / 100 : 0;
}

export const ReportsService = {
  async getReport(brandId: string, period: string) {
    const { dateStart, dateEnd } = periodToDateRange(period);
    const prev = prevPeriod(period);
    const { dateStart: prevStart, dateEnd: prevEnd } = periodToDateRange(prev);

    // Load conversion action types configured for this brand
    const convTypes = await ReportsRepository.getMetaConversionTypes(brandId);

    const [
      goal,
      analyses,
      metaCur,
      metaPrev,
      metaMonthly,
      metaTopAds,
      tiktokSnapshots,
      tiktokFollowers,
      tiktokVideos,
      tiktokAdsCur,
      tiktokAdsPrev,
      tiktokAdsTopAds,
      tiktokDemographics,
      tiktokCurrentSnapshot,
    ] = await Promise.all([
      ReportsRepository.getGoal(brandId, period),
      ReportsRepository.getAnalyses(brandId, period),
      ReportsRepository.getMetaKpis(brandId, dateStart, dateEnd, convTypes),
      ReportsRepository.getMetaKpis(brandId, prevStart, prevEnd, convTypes),
      ReportsRepository.getMetaMonthly(brandId, dateStart, dateEnd, convTypes),
      ReportsRepository.getMetaTopAds(brandId, dateStart, dateEnd, convTypes),
      ReportsRepository.getTiktokOrganic(brandId, dateStart, dateEnd),
      ReportsRepository.getTiktokOrgFollowersRange(brandId, dateStart, dateEnd),
      ReportsRepository.getTiktokTopVideos(brandId, dateStart, dateEnd),
      ReportsRepository.getTiktokAdsKpis(brandId, dateStart, dateEnd),
      ReportsRepository.getTiktokAdsKpis(brandId, prevStart, prevEnd),
      ReportsRepository.getTiktokAdsTopAds(brandId, dateStart, dateEnd),
      ReportsRepository.getTiktokAdsDemographics(brandId, dateStart, dateEnd),
      ReportsRepository.getTiktokCurrentSnapshot(brandId),
    ]);

    // Meta KPI numbers (ensure numeric types from raw queries)
    const mCur = {
      spend: Number(metaCur?.spend ?? 0),
      impressions: Number(metaCur?.impressions ?? 0),
      reach: Number(metaCur?.reach ?? 0),
      clicks: Number(metaCur?.clicks ?? 0),
      conversions: Number(metaCur?.conversions ?? 0),
      engagements: Number(metaCur?.engagements ?? 0),
    };
    const mPrev = {
      spend: Number(metaPrev?.spend ?? 0),
      impressions: Number(metaPrev?.impressions ?? 0),
      reach: Number(metaPrev?.reach ?? 0),
      clicks: Number(metaPrev?.clicks ?? 0),
      conversions: Number(metaPrev?.conversions ?? 0),
      engagements: Number(metaPrev?.engagements ?? 0),
    };

    // TikTok Ads numbers
    const taCur = {
      spend: Number(tiktokAdsCur?.spend ?? 0),
      impressions: Number(tiktokAdsCur?.impressions ?? 0),
      reach: Number(tiktokAdsCur?.reach ?? 0),
      clicks: Number(tiktokAdsCur?.clicks ?? 0),
      conversions: Number(tiktokAdsCur?.conversions ?? 0),
      engagements: Number(tiktokAdsCur?.engagements ?? 0),
    };
    const taPrev = {
      spend: Number(tiktokAdsPrev?.spend ?? 0),
      impressions: Number(tiktokAdsPrev?.impressions ?? 0),
      conversions: Number(tiktokAdsPrev?.conversions ?? 0),
    };

    // TikTok organic — detect if we have real snapshots or need fallback
    const hasOrgSnapshots = (tiktokSnapshots?.length ?? 0) > 0;
    const tiktokTotalViews = tiktokSnapshots?.reduce((s, r) => s + Number(r.likes_count), 0) ?? 0;
    const followersGained = hasOrgSnapshots
      ? (tiktokFollowers.end ?? 0) - (tiktokFollowers.start ?? 0)
      : 0;

    // TikTok Ads extended KPIs
    const taCurExt = {
      ...taCur,
      video_plays:        Number(tiktokAdsCur?.video_plays ?? 0),
      video_watched_2s:   Number(tiktokAdsCur?.video_watched_2s ?? 0),
      video_watched_6s:   Number(tiktokAdsCur?.video_watched_6s ?? 0),
      video_views_p100:   Number(tiktokAdsCur?.video_views_p100 ?? 0),
      average_video_play: Number(tiktokAdsCur?.average_video_play ?? 0),
      frequency:          Number(tiktokAdsCur?.frequency ?? 0),
      profile_visits:     Number(tiktokAdsCur?.profile_visits ?? 0),
      followers_gained:   Number(tiktokAdsCur?.followers_gained ?? 0),
      likes:              Number(tiktokAdsCur?.likes ?? 0),
      comments:           Number(tiktokAdsCur?.comments ?? 0),
      shares:             Number(tiktokAdsCur?.shares ?? 0),
    };

    return {
      period,
      dateStart,
      dateEnd,
      prevPeriod: prev,

      goals: goal ?? null,

      meta: {
        current: {
          spend: mCur.spend,
          impressions: mCur.impressions,
          reach: mCur.reach,
          clicks: mCur.clicks,
          conversions: mCur.conversions,
          engagements: mCur.engagements,
          cpl: cpl(mCur.spend, mCur.conversions),
          cpm: cpm(mCur.spend, mCur.impressions),
          frequency: mCur.impressions > 0 && mCur.reach > 0
            ? Math.round((mCur.impressions / mCur.reach) * 100) / 100
            : 0,
        },
        previous: {
          spend: mPrev.spend,
          impressions: mPrev.impressions,
          reach: mPrev.reach,
          conversions: mPrev.conversions,
          engagements: mPrev.engagements,
          cpl: cpl(mPrev.spend, mPrev.conversions),
        },
        delta: {
          spend: delta(mCur.spend, mPrev.spend),
          impressions: delta(mCur.impressions, mPrev.impressions),
          reach: delta(mCur.reach, mPrev.reach),
          conversions: delta(mCur.conversions, mPrev.conversions),
          engagements: delta(mCur.engagements, mPrev.engagements),
          cpl: delta(cpl(mCur.spend, mCur.conversions), cpl(mPrev.spend, mPrev.conversions)),
        },
        compliance: goal ? {
          budget: compliance(mCur.spend, goal.budget),
          leads: compliance(mCur.conversions, goal.leads),
          impressions: compliance(mCur.impressions, goal.impressions),
          reach: compliance(mCur.reach, goal.reach),
          interactions: compliance(mCur.engagements, goal.interactions),
        } : null,
        monthly: (metaMonthly ?? []).map((r) => ({
          month: r.month,
          spend: Number(r.spend),
          conversions: Number(r.conversions),
          impressions: Number(r.impressions),
          reach: Number(r.reach),
          clicks: Number(r.clicks),
        })),
        topAds: await ReportsService._enrichAdsWithThumbnails(
          (metaTopAds ?? []).map((r) => ({
            ad: r.ad,
            ad_id: r.ad_id,
            campaign: r.campaign,
            spend: Number(r.spend),
            conversions: Number(r.conversions),
            impressions: Number(r.impressions),
            reach: Number(r.reach),
            image_url: r.image_url,
            cpl: cpl(Number(r.spend), Number(r.conversions)),
            cpm: cpm(Number(r.spend), Number(r.impressions)),
          }))
        ),
      },

      tiktokOrganic: {
        followersEnd: hasOrgSnapshots ? tiktokFollowers.end : (tiktokCurrentSnapshot?.follower_count ?? 0),
        followersGained,
        totalLikes: hasOrgSnapshots ? tiktokTotalViews : (tiktokCurrentSnapshot?.likes_count ?? 0),
        snapshots: tiktokSnapshots ?? [],
        topVideos: tiktokVideos ?? [],
        // fallback metadata — shown in UI when no period snapshots exist
        isCurrentSnapshot: !hasOrgSnapshots && !!tiktokCurrentSnapshot,
        currentSnapshotDate: !hasOrgSnapshots ? new Date().toISOString().slice(0, 10) : null,
      },

      tiktokAds: {
        current: {
          spend: taCurExt.spend,
          impressions: taCurExt.impressions,
          reach: taCurExt.reach,
          clicks: taCurExt.clicks,
          conversions: taCurExt.conversions,
          engagements: taCurExt.engagements,
          cpl: cpl(taCurExt.spend, taCurExt.conversions),
          cpm: cpm(taCurExt.spend, taCurExt.impressions),
          // video
          video_plays: taCurExt.video_plays,
          video_watched_2s: taCurExt.video_watched_2s,
          video_watched_6s: taCurExt.video_watched_6s,
          video_views_p100: taCurExt.video_views_p100,
          average_video_play: taCurExt.average_video_play,
          video_completion_rate: taCurExt.video_plays > 0
            ? Math.round((taCurExt.video_views_p100 / taCurExt.video_plays) * 1000) / 10
            : 0,
          // audience
          frequency: taCurExt.frequency,
          profile_visits: taCurExt.profile_visits,
          followers_gained: taCurExt.followers_gained,
          likes: taCurExt.likes,
          comments: taCurExt.comments,
          shares: taCurExt.shares,
        },
        previous: {
          spend: taPrev.spend,
          impressions: taPrev.impressions,
          conversions: taPrev.conversions,
          cpl: cpl(taPrev.spend, taPrev.conversions),
        },
        delta: {
          spend: delta(taCurExt.spend, taPrev.spend),
          impressions: delta(taCurExt.impressions, taPrev.impressions),
          conversions: delta(taCurExt.conversions, taPrev.conversions),
          cpl: delta(cpl(taCurExt.spend, taCurExt.conversions), cpl(taPrev.spend, taPrev.conversions)),
        },
        compliance: goal ? {
          leads: compliance(taCurExt.conversions, goal.tiktok_ads_leads),
          impressions: compliance(taCurExt.impressions, goal.tiktok_ads_impressions),
        } : null,
        demographics: tiktokDemographics ?? { age: [], gender: [], country: [] },
        topAds: (tiktokAdsTopAds ?? []).map((r) => ({
          ad: r.ad,
          ad_id: r.ad_id,
          campaign: r.campaign,
          objective: r.objective,
          spend: Number(r.spend),
          conversions: Number(r.conversions),
          impressions: Number(r.impressions),
          reach: Number(r.reach),
          image_url: r.image_url,
          cpl: cpl(Number(r.spend), Number(r.conversions)),
          cpm: cpm(Number(r.spend), Number(r.impressions)),
        })),
      },

      analyses,
    };
  },

  // Fetch Meta ad thumbnail URLs via Graph API for ads that have no image_url stored
  async _enrichAdsWithThumbnails<T extends { ad_id: string; image_url: string | null }>(ads: T[]): Promise<T[]> {
    const token = config.META_ACCESS_TOKEN;
    if (!token || !ads.length) return ads;

    const missing = ads.filter(a => !a.image_url && a.ad_id);
    if (!missing.length) return ads;

    await Promise.all(
      missing.map(async (ad) => {
        try {
          const url = `https://graph.facebook.com/${config.META_API_VERSION}/${ad.ad_id}?fields=creative{thumbnail_url}&access_token=${token}`;
          const res = await fetch(url);
          if (!res.ok) return;
          const data: any = await res.json();
          const thumb = data?.creative?.thumbnail_url;
          if (thumb) (ad as any).image_url = thumb;
        } catch (e: any) {
          logger.debug(`[ReportsService] Could not fetch thumbnail for ad ${ad.ad_id}: ${e.message}`);
        }
      })
    );
    return ads;
  },

  async saveGoal(brandId: string, period: string, data: ReportGoalInput) {
    return ReportsRepository.upsertGoal(brandId, period, data);
  },

  async getGoal(brandId: string, period: string) {
    return ReportsRepository.getGoal(brandId, period);
  },

  buildDataHash(data: object): string {
    return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
  },

  async saveAnalysis(brandId: string, period: string, section: string, content: string, dataHash: string) {
    return ReportsRepository.upsertAnalysis(brandId, period, section, content, dataHash);
  },
};
