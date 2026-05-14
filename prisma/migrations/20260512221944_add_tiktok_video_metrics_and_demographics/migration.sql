-- AlterTable
ALTER TABLE "tiktok_business_metrics" ADD COLUMN     "average_video_play" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "comments" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "followers_gained" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "frequency" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "likes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "profile_visits" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "shares" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_plays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_views_p100" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_views_p25" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_views_p50" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_views_p75" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_watched_2s" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "video_watched_6s" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "tiktok_business_demographics" (
    "id" TEXT NOT NULL,
    "advertiser_id" TEXT NOT NULL,
    "brandId" TEXT,
    "date" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "spend" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tiktok_business_demographics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tiktok_business_demographics_advertiser_id_date_idx" ON "tiktok_business_demographics"("advertiser_id", "date");

-- CreateIndex
CREATE INDEX "tiktok_business_demographics_brandId_idx" ON "tiktok_business_demographics"("brandId");

-- CreateIndex
CREATE UNIQUE INDEX "tiktok_business_demographics_advertiser_id_date_dimension_v_key" ON "tiktok_business_demographics"("advertiser_id", "date", "dimension", "value");
