import { logger } from "../../core/utils/logger";

const adsSdk = require('facebook-nodejs-business-sdk');

const FacebookAdsApi = adsSdk.FacebookAdsApi;
const Business = adsSdk.Business;
const User = adsSdk.User;
const Page = adsSdk.Page;

export interface MetaSdkPage {
  id: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: {
    id?: string;
    username?: string;
    profile_picture_url?: string;
    followers_count?: number;
  };
}

export interface MetaSdkAdAccount {
  id: string;
  name?: string;
  account_id?: string;
}

function exportData(item: any) {
  return item?.exportAllData ? item.exportAllData() : item;
}

async function cursorToArray(cursor: any): Promise<any[]> {
  const rows: any[] = [];
  let page = cursor;
  while (page) {
    rows.push(...Array.from(page).map(exportData));
    if (!page.hasNext || !page.hasNext()) break;
    page = await page.next();
  }
  return rows;
}

function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (!row.id || seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export class MetaSdkService {
  private api: any;

  constructor(private readonly accessToken: string) {
    this.api = FacebookAdsApi.init(accessToken);
  }

  async getUserPages(): Promise<MetaSdkPage[]> {
    const user = new User('me', undefined, undefined, this.api);
    const fields = ['id', 'name', 'access_token', 'instagram_business_account{id,username,profile_picture_url,followers_count}'];
    const cursor = await user.getAccounts(fields, { limit: 100 });
    return uniqueById(await cursorToArray(cursor));
  }

  async getUserAdAccounts(): Promise<MetaSdkAdAccount[]> {
    const user = new User('me', undefined, undefined, this.api);
    const cursor = await user.getAdAccounts(['id', 'name', 'account_id'], { limit: 200 });
    return uniqueById(await cursorToArray(cursor));
  }

  async getBusinessPages(businessId: string): Promise<MetaSdkPage[]> {
    const business = new Business(businessId, undefined, undefined, this.api);
    const fields = ['id', 'name', 'access_token', 'instagram_business_account{id,username,profile_picture_url,followers_count}'];
    const [owned, client] = await Promise.all([
      business.getOwnedPages(fields, { limit: 200 }).then(cursorToArray).catch(() => []),
      business.getClientPages(fields, { limit: 200 }).then(cursorToArray).catch(() => []),
    ]);
    return uniqueById([...owned, ...client]);
  }

  async getBusinessAdAccounts(businessId: string): Promise<MetaSdkAdAccount[]> {
    const business = new Business(businessId, undefined, undefined, this.api);
    const fields = ['id', 'name', 'account_id'];
    const [owned, client] = await Promise.all([
      business.getOwnedAdAccounts(fields, { limit: 200 }).then(cursorToArray).catch(() => []),
      business.getClientAdAccounts(fields, { limit: 200 }).then(cursorToArray).catch(() => []),
    ]);
    return uniqueById([...owned, ...client]);
  }

  async getPageAccessToken(pageId: string): Promise<string | undefined> {
    const page = new Page(pageId, undefined, undefined, this.api);
    const data = exportData(await page.read(['access_token']));
    return data?.access_token;
  }
}
