type SdkModule = Record<string, any>;

const importEsm = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<SdkModule>;

export class TiktokBusinessSdk {
  private sdk?: SdkModule;

  private async load(): Promise<SdkModule> {
    if (!this.sdk) {
      this.sdk = await importEsm('tiktok-business-api-sdk-official');
    }
    return this.sdk;
  }

  private async call<T>(fn: (sdk: SdkModule, callback: (error: any, data: T, response: any) => void) => void): Promise<T> {
    const sdk = await this.load();
    return new Promise<T>((resolve, reject) => {
      fn(sdk, (error, data, response) => {
        if (error) {
          const body = error.response?.body || response?.body;
          const message = body?.message || error.message || 'TikTok Business SDK request failed';
          reject(new Error(message));
          return;
        }
        resolve(data);
      });
    });
  }

  async exchangeCode(params: { appId: string; secret: string; authCode: string }): Promise<any> {
    return this.call((sdk, callback) => {
      const api = new sdk.AuthenticationApi();
      const body = new sdk.Oauth2AccessTokenBody(params.appId, params.authCode, params.secret);
      api.oauth2AccessToken({ body }, callback);
    });
  }

  async getAdvertisers(params: { appId: string; secret: string; accessToken: string }): Promise<any> {
    return this.call((sdk, callback) => {
      const api = new sdk.AuthenticationApi();
      api.oauth2AdvertiserGet(params.appId, params.secret, params.accessToken, callback);
    });
  }

  async getIntegratedReport(params: {
    accessToken: string;
    reportType: string;
    opts: Record<string, any>;
  }): Promise<any> {
    return this.call((sdk, callback) => {
      const api = new sdk.ReportingApi();
      api.reportIntegratedGet(params.reportType, params.accessToken, params.opts, callback);
    });
  }
}

export const tiktokBusinessSdk = new TiktokBusinessSdk();
