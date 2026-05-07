CREATE TABLE "tiktok_business_accounts" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "advertiser_id" TEXT NOT NULL,
    "advertiser_name" TEXT,
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT,
    "token_type" TEXT NOT NULL DEFAULT 'Bearer',
    "scope" TEXT,
    "expires_at" TIMESTAMP(3),
    "refresh_expires_at" TIMESTAMP(3),
    "needs_reconnect" BOOLEAN NOT NULL DEFAULT false,
    "sync_enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_synced_at" TIMESTAMP(3),
    "connected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tiktok_business_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tiktok_business_accounts_advertiser_id_key" ON "tiktok_business_accounts"("advertiser_id");
CREATE INDEX "tiktok_business_accounts_brandId_idx" ON "tiktok_business_accounts"("brandId");
CREATE INDEX "tiktok_business_accounts_needs_reconnect_idx" ON "tiktok_business_accounts"("needs_reconnect");

ALTER TABLE "tiktok_business_accounts"
ADD CONSTRAINT "tiktok_business_accounts_brandId_fkey"
FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;
