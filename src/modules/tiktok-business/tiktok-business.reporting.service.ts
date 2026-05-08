import { TiktokBusinessRepository } from './tiktok-business.repository';

export class TiktokBusinessReportingService {
  async listAccounts() {
    const accounts = (await TiktokBusinessRepository.getAccounts()).filter(Boolean);
    return accounts.map((acc) => ({
      id: acc.id,
      advertiser_id: acc.advertiser_id,
      advertiser_name: acc.advertiser_name,
      brandId: acc.brandId,
      brand: acc.brand,
      last_synced_at: acc.last_synced_at,
      token_status: acc.needs_reconnect ? 'expired' : this.tokenStatus(acc.expires_at),
    }));
  }

  private tokenStatus(expiresAt: Date | null) {
    if (!expiresAt) return 'no_expiry';
    const remaining = expiresAt.getTime() - Date.now();
    if (remaining <= 0) return 'expired';
    if (remaining < 7 * 24 * 60 * 60 * 1000) return 'expiring_soon';
    return 'valid';
  }
}
