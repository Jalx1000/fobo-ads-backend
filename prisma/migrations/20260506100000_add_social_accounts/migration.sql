CREATE TABLE "social_accounts" (
    "id"                 TEXT NOT NULL,
    "brandId"            TEXT,
    "network"            TEXT NOT NULL,
    "external_id"        TEXT NOT NULL,
    "display_name"       TEXT,
    "username"           TEXT,
    "avatar_url"         TEXT,
    "parent_account_id"  TEXT,
    "ad_account_id"      TEXT,
    "ad_account_name"    TEXT,
    "access_token"       TEXT NOT NULL,
    "refresh_token"      TEXT,
    "token_type"         TEXT NOT NULL DEFAULT 'Bearer',
    "scope"              TEXT,
    "expires_at"         TIMESTAMP(3),
    "refresh_expires_at" TIMESTAMP(3),
    "source"             TEXT NOT NULL DEFAULT 'oauth',
    "needs_reconnect"    BOOLEAN NOT NULL DEFAULT false,
    "sync_enabled"       BOOLEAN NOT NULL DEFAULT true,
    "last_synced_at"     TIMESTAMP(3),
    "connected_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "network_external_id" ON "social_accounts"("network", "external_id");
CREATE INDEX "social_accounts_brandId_idx"         ON "social_accounts"("brandId");
CREATE INDEX "social_accounts_network_idx"          ON "social_accounts"("network");
CREATE INDEX "social_accounts_needs_reconnect_idx"  ON "social_accounts"("needs_reconnect");

ALTER TABLE "social_accounts"
    ADD CONSTRAINT "social_accounts_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "brands"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "social_accounts"
    ADD CONSTRAINT "social_accounts_parent_account_id_fkey"
    FOREIGN KEY ("parent_account_id") REFERENCES "social_accounts"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
