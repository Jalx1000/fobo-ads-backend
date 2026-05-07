-- CreateTable: google_accounts (OAuth tokens for Google Analytics)
CREATE TABLE IF NOT EXISTS "google_accounts" (
    "id" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "email" TEXT,
    "google_user_id" TEXT NOT NULL,
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "token_expiry" TIMESTAMP(3) NOT NULL,
    "property_id" TEXT NOT NULL,
    "property_name" TEXT,
    "scope" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable: google_analytics_metrics (native GA4 schema)
CREATE TABLE IF NOT EXISTS "google_analytics_metrics" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "session_source" TEXT NOT NULL DEFAULT '',
    "session_medium" TEXT NOT NULL DEFAULT '',
    "sessions" INTEGER NOT NULL DEFAULT 0,
    "active_users" INTEGER NOT NULL DEFAULT 0,
    "new_users" INTEGER NOT NULL DEFAULT 0,
    "screen_page_views" INTEGER NOT NULL DEFAULT 0,
    "bounce_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avg_session_duration" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "key_events" INTEGER NOT NULL DEFAULT 0,
    "event_count" INTEGER NOT NULL DEFAULT 0,
    "total_revenue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_analytics_metrics_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "google_accounts_google_user_id_key" ON "google_accounts"("google_user_id");
CREATE INDEX IF NOT EXISTS "google_accounts_client_idx" ON "google_accounts"("client");

CREATE INDEX IF NOT EXISTS "google_analytics_metrics_client_date_idx" ON "google_analytics_metrics"("client", "date");
CREATE INDEX IF NOT EXISTS "google_analytics_metrics_property_id_date_idx" ON "google_analytics_metrics"("property_id", "date");
CREATE UNIQUE INDEX IF NOT EXISTS "google_analytics_metrics_property_id_date_session_source_se_key" ON "google_analytics_metrics"("property_id", "date", "session_source", "session_medium");
