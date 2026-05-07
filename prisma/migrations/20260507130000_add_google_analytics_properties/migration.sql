-- CreateTable: google_analytics_properties
CREATE TABLE "google_analytics_properties" (
    "id"             TEXT NOT NULL,
    "google_user_id" TEXT NOT NULL,
    "property_id"    TEXT NOT NULL,
    "property_name"  TEXT,
    "is_active"      BOOLEAN NOT NULL DEFAULT true,
    "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_analytics_properties_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "google_analytics_properties_google_user_id_property_id_key"
    ON "google_analytics_properties"("google_user_id", "property_id");

CREATE INDEX "google_analytics_properties_google_user_id_idx"
    ON "google_analytics_properties"("google_user_id");

-- AddForeignKey
ALTER TABLE "google_analytics_properties"
    ADD CONSTRAINT "google_analytics_properties_google_user_id_fkey"
    FOREIGN KEY ("google_user_id") REFERENCES "google_accounts"("google_user_id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate existing property_id data from google_accounts
INSERT INTO "google_analytics_properties" ("id", "google_user_id", "property_id", "property_name", "is_active", "created_at")
SELECT
    gen_random_uuid()::text,
    "google_user_id",
    "property_id",
    "property_name",
    true,
    NOW()
FROM "google_accounts"
WHERE "property_id" IS NOT NULL AND "property_id" != '';

-- Drop old columns from google_accounts
ALTER TABLE "google_accounts" DROP COLUMN IF EXISTS "property_id";
ALTER TABLE "google_accounts" DROP COLUMN IF EXISTS "property_name";
