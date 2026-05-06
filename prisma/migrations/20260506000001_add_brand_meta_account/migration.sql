-- CreateTable: brands
CREATE TABLE "brands" (
    "id"         TEXT NOT NULL,
    "name"       TEXT NOT NULL,
    "slug"       TEXT NOT NULL,
    "agency"     TEXT,
    "active"     BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "brands_name_key" ON "brands"("name");
CREATE UNIQUE INDEX "brands_slug_key" ON "brands"("slug");

-- CreateTable: meta_accounts
CREATE TABLE "meta_accounts" (
    "id"                    TEXT NOT NULL,
    "brandId"               TEXT NOT NULL,
    "page_id"               TEXT NOT NULL,
    "page_name"             TEXT,
    "page_token"            TEXT NOT NULL,
    "page_token_expires_at" TIMESTAMP(3),
    "ig_account_id"         TEXT,
    "ig_username"           TEXT,
    "ad_account_id"         TEXT,
    "scope"                 TEXT,
    "connected_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_synced_at"        TIMESTAMP(3),

    CONSTRAINT "meta_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "meta_accounts_page_id_key" ON "meta_accounts"("page_id");
CREATE INDEX "meta_accounts_brandId_idx" ON "meta_accounts"("brandId");

-- AddForeignKey
ALTER TABLE "meta_accounts"
    ADD CONSTRAINT "meta_accounts_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "brands"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
