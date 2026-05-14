-- AlterTable
ALTER TABLE "tiktok_accounts" ADD COLUMN     "brandId" TEXT;

-- CreateIndex
CREATE INDEX "tiktok_accounts_brandId_idx" ON "tiktok_accounts"("brandId");

-- AddForeignKey
ALTER TABLE "tiktok_accounts" ADD CONSTRAINT "tiktok_accounts_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;
