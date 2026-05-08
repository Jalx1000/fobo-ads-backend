CREATE TABLE "instagram_accounts" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "meta_account_id" TEXT,
    "ig_user_id" TEXT NOT NULL,
    "username" TEXT,
    "display_name" TEXT,
    "profile_picture_url" TEXT,
    "access_token" TEXT NOT NULL,
    "token_type" TEXT NOT NULL DEFAULT 'Bearer',
    "scope" TEXT,
    "source" TEXT NOT NULL DEFAULT 'meta',
    "expires_at" TIMESTAMP(3),
    "needs_reconnect" BOOLEAN NOT NULL DEFAULT false,
    "sync_enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_synced_at" TIMESTAMP(3),
    "connected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instagram_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "meta_ad_accounts" (
    "id" TEXT NOT NULL,
    "brandId" TEXT,
    "meta_account_id" TEXT,
    "ad_account_id" TEXT NOT NULL,
    "name" TEXT,
    "account_id" TEXT,
    "access_token" TEXT NOT NULL,
    "token_type" TEXT NOT NULL DEFAULT 'Bearer',
    "scope" TEXT,
    "source" TEXT NOT NULL DEFAULT 'meta',
    "expires_at" TIMESTAMP(3),
    "needs_reconnect" BOOLEAN NOT NULL DEFAULT false,
    "sync_enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_synced_at" TIMESTAMP(3),
    "connected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meta_ad_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "instagram_accounts_ig_user_id_key" ON "instagram_accounts"("ig_user_id");
CREATE INDEX "instagram_accounts_brandId_idx" ON "instagram_accounts"("brandId");
CREATE INDEX "instagram_accounts_meta_account_id_idx" ON "instagram_accounts"("meta_account_id");
CREATE INDEX "instagram_accounts_needs_reconnect_idx" ON "instagram_accounts"("needs_reconnect");

CREATE UNIQUE INDEX "meta_ad_accounts_ad_account_id_key" ON "meta_ad_accounts"("ad_account_id");
CREATE INDEX "meta_ad_accounts_brandId_idx" ON "meta_ad_accounts"("brandId");
CREATE INDEX "meta_ad_accounts_meta_account_id_idx" ON "meta_ad_accounts"("meta_account_id");
CREATE INDEX "meta_ad_accounts_needs_reconnect_idx" ON "meta_ad_accounts"("needs_reconnect");

ALTER TABLE "instagram_accounts"
ADD CONSTRAINT "instagram_accounts_brandId_fkey"
FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "instagram_accounts"
ADD CONSTRAINT "instagram_accounts_meta_account_id_fkey"
FOREIGN KEY ("meta_account_id") REFERENCES "meta_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "meta_ad_accounts"
ADD CONSTRAINT "meta_ad_accounts_brandId_fkey"
FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "meta_ad_accounts"
ADD CONSTRAINT "meta_ad_accounts_meta_account_id_fkey"
FOREIGN KEY ("meta_account_id") REFERENCES "meta_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
