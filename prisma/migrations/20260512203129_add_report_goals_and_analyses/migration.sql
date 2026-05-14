-- CreateTable
CREATE TABLE "report_goals" (
    "id" SERIAL NOT NULL,
    "brandId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "budget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "leads" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "interactions" INTEGER NOT NULL DEFAULT 0,
    "tiktok_views" INTEGER NOT NULL DEFAULT 0,
    "tiktok_followers" INTEGER NOT NULL DEFAULT 0,
    "tiktok_ads_leads" INTEGER NOT NULL DEFAULT 0,
    "tiktok_ads_impressions" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_analyses" (
    "id" SERIAL NOT NULL,
    "brandId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "data_hash" TEXT NOT NULL,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_goals_brandId_period_key" ON "report_goals"("brandId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "report_analyses_brandId_period_section_key" ON "report_analyses"("brandId", "period", "section");

-- AddForeignKey
ALTER TABLE "report_goals" ADD CONSTRAINT "report_goals_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_analyses" ADD CONSTRAINT "report_analyses_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;
