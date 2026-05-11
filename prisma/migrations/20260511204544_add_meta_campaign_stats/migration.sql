-- CreateTable
CREATE TABLE "meta_campaign_stats" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "ad_account_id" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "campaign" TEXT NOT NULL,
    "date_start" TEXT NOT NULL,
    "date_end" TEXT NOT NULL,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "spend" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meta_campaign_stats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meta_campaign_stats_brandId_idx" ON "meta_campaign_stats"("brandId");

-- CreateIndex
CREATE INDEX "meta_campaign_stats_client_date_start_date_end_idx" ON "meta_campaign_stats"("client", "date_start", "date_end");

-- CreateIndex
CREATE UNIQUE INDEX "meta_campaign_stats_ad_account_id_campaign_date_start_date__key" ON "meta_campaign_stats"("ad_account_id", "campaign", "date_start", "date_end");
