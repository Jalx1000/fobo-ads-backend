-- AlterTable
ALTER TABLE "instagram_accounts" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "meta_ad_accounts" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "meta_metrics" ADD COLUMN     "actions_json" JSONB NOT NULL DEFAULT '[]',
ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "brand_report_configs" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "conversion_action_types" JSONB NOT NULL DEFAULT '["lead","onsite_conversion.lead_grouped","onsite_conversion.messaging_conversation_started","onsite_conversion.messaging_conversation_started_7d"]',
    "kpi_cards" JSONB NOT NULL DEFAULT '[]',
    "layout" TEXT NOT NULL DEFAULT '3col',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_report_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brand_report_configs_brandId_key" ON "brand_report_configs"("brandId");

-- AddForeignKey
ALTER TABLE "brand_report_configs" ADD CONSTRAINT "brand_report_configs_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "meta_metric_unique_constraint" RENAME TO "meta_metrics_ad_account_id_date_platform_campaign_adset_ad__key";
