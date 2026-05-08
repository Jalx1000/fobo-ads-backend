-- CreateTable
CREATE TABLE "meta_metrics" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "meta_account_id" TEXT,
    "ad_account_id" TEXT,
    "client" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'all',
    "type" TEXT NOT NULL DEFAULT 'ad',
    "date" TEXT NOT NULL,
    "campaign" TEXT,
    "adset" TEXT,
    "ad" TEXT,
    "ad_id" TEXT,
    "objective" TEXT,
    "image_url" TEXT,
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
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meta_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "meta_metric_unique_constraint"
ON "meta_metrics"("ad_account_id", "date", "platform", "campaign", "adset", "ad", "ad_id");

-- CreateIndex
CREATE INDEX "meta_metrics_brandId_date_idx" ON "meta_metrics"("brandId", "date");

-- CreateIndex
CREATE INDEX "meta_metrics_client_date_idx" ON "meta_metrics"("client", "date");
