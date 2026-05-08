-- CreateTable
CREATE TABLE "tiktok_business_metrics" (
    "id" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ad',
    "date" TEXT NOT NULL,
    "campaign" TEXT,
    "adset" TEXT,
    "ad" TEXT,
    "ad_id" TEXT,
    "objective" TEXT,
    "content" TEXT,
    "image_url" TEXT,
    "permalink" TEXT,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "ctr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cpm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "spend" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "engagements" INTEGER NOT NULL DEFAULT 0,
    "cost_per_result" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tiktok_business_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tiktok_business_metrics_client_date_campaign_adset_ad_ad_id_key" ON "tiktok_business_metrics"("client", "date", "campaign", "adset", "ad", "ad_id");
