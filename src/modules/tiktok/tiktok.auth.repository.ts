import { prisma } from '../../core/database/prisma.service';
import type { TiktokTokenResponse } from './tiktok.auth.service';

export interface TiktokProfileInfo {
  display_name?: string;
  avatar_url?: string;
  follower_count?: number;
  following_count?: number;
  likes_count?: number;
  video_count?: number;
}

export class TiktokAuthRepository {
  /**
   * Upserts a TikTok account with its tokens and optional profile info.
   * Calculations for expiry follow TikTok v2 documentation (expires_in is in seconds).
   * If `client` is provided, it is set on create and overwritten on update only when non-empty,
   * so subsequent OAuth refreshes without a client param don't wipe the association.
   */
  static async saveAccount(tokens: TiktokTokenResponse, profile?: TiktokProfileInfo, client?: string) {
    const now = Date.now();
    const expires_at = new Date(now + tokens.expires_in * 1000);

    // TikTok v2 usually returns refresh_expires_in in seconds.
    // If missing (e.g. on some refresh responses), we keep the existing or default to 1 year.
    const refresh_expires_at = tokens.refresh_expires_in
      ? new Date(now + tokens.refresh_expires_in * 1000)
      : undefined;

    const updateData = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      scope: tokens.scope,
      token_type: tokens.token_type || 'Bearer',
      expires_at,
      ...(refresh_expires_at && { refresh_expires_at }),
      ...(client && { client }),
      ...(profile && {
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
        follower_count: profile.follower_count,
        following_count: profile.following_count,
        likes_count: profile.likes_count,
        video_count: profile.video_count,
      }),
    };

    return prisma.tiktokAccount.upsert({
      where: { open_id: tokens.open_id },
      create: {
        open_id: tokens.open_id,
        ...updateData,
        refresh_expires_at: refresh_expires_at || new Date(now + 31536000 * 1000),
      },
      update: updateData,
    });
  }

  static async findByOpenId(open_id: string) {
    return prisma.tiktokAccount.findUnique({ where: { open_id } });
  }

  static async deleteByOpenId(open_id: string) {
    return prisma.tiktokAccount.delete({ where: { open_id } });
  }

  /**
   * Updates only profile statistics (e.g. when syncing metrics).
   */
  static async updateProfileStats(open_id: string, stats: TiktokProfileInfo) {
    return prisma.tiktokAccount.update({
      where: { open_id },
      data: stats,
    });
  }
}
