-- AlterTable
ALTER TABLE "metrics" ADD COLUMN     "cpm" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "engagements" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "objective" TEXT;

-- AlterTable
ALTER TABLE "tiktok_accounts" ADD COLUMN     "bio_description" TEXT,
ADD COLUMN     "client" TEXT;

-- CreateTable
CREATE TABLE "tiktok_daily_snapshots" (
    "id" TEXT NOT NULL,
    "open_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "follower_count" INTEGER NOT NULL DEFAULT 0,
    "following_count" INTEGER NOT NULL DEFAULT 0,
    "likes_count" INTEGER NOT NULL DEFAULT 0,
    "video_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tiktok_daily_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tiktok_daily_snapshots_open_id_date_idx" ON "tiktok_daily_snapshots"("open_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "tiktok_daily_snapshots_open_id_date_key" ON "tiktok_daily_snapshots"("open_id", "date");

-- CreateIndex
CREATE INDEX "tiktok_accounts_client_idx" ON "tiktok_accounts"("client");

-- AddForeignKey
ALTER TABLE "tiktok_daily_snapshots" ADD CONSTRAINT "tiktok_daily_snapshots_open_id_fkey" FOREIGN KEY ("open_id") REFERENCES "tiktok_accounts"("open_id") ON DELETE CASCADE ON UPDATE CASCADE;
