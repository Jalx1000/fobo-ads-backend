-- CreateTable
CREATE TABLE "metrics" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'all',
    "client" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ad',
    "date" TEXT NOT NULL,
    "campaign" TEXT,
    "adset" TEXT,
    "ad" TEXT,
    "ad_id" TEXT,
    "content" TEXT,
    "image_url" TEXT,
    "permalink" TEXT,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "ctr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "spend" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "cost_per_result" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organic_metrics" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "followers_count" INTEGER NOT NULL,
    "new_followers" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organic_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posts" (
    "id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "platform" TEXT,
    "client" TEXT NOT NULL,
    "title" TEXT,
    "content" TEXT,
    "author" TEXT,
    "author_image" TEXT,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "image_url" TEXT,
    "permalink" TEXT,
    "published_at" TIMESTAMP(3) NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "engagements" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "engagement_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "metrics_source_platform_client_date_campaign_adset_ad_ad_id_key" ON "metrics"("source", "platform", "client", "date", "campaign", "adset", "ad", "ad_id");

-- CreateIndex
CREATE UNIQUE INDEX "organic_metrics_source_client_date_key" ON "organic_metrics"("source", "client", "date");

-- CreateIndex
CREATE UNIQUE INDEX "posts_external_id_key" ON "posts"("external_id");

-- CreateIndex
CREATE INDEX "posts_client_source_type_status_published_at_idx" ON "posts"("client", "source", "type", "status", "published_at");
