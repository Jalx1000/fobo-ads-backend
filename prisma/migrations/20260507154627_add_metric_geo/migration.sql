-- AlterTable
ALTER TABLE "brands" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "social_accounts" ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "metric_geo" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "device_platform" TEXT NOT NULL DEFAULT 'all',
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "spend" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metric_geo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "metric_geo_client_date_idx" ON "metric_geo"("client", "date");

-- CreateIndex
CREATE UNIQUE INDEX "metric_geo_source_client_date_country_device_platform_key" ON "metric_geo"("source", "client", "date", "country", "device_platform");

-- RenameIndex
ALTER INDEX "network_external_id" RENAME TO "social_accounts_network_external_id_key";
