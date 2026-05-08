import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetaAccountRepository } from './meta.account.repository';
import { MetaSdkService } from './meta.sdk';
import { SocialAccountRepository } from '../accounts/accounts.repository';

export interface BmPage {
  id: string;
  name: string;
  ig_account_id?: string;
  ig_username?: string;
}

export interface BmAdAccount {
  id: string;
  name: string;
  account_id: string;
}

export class MetaBmService {
  private get token(): string {
    const t = config.META_SYSTEM_USER_TOKEN || config.META_ACCESS_TOKEN;
    if (!t) throw new Error('No hay token del sistema configurado (META_SYSTEM_USER_TOKEN o META_ACCESS_TOKEN)');
    return t;
  }

  private get bmId(): string {
    if (!config.META_BUSINESS_MANAGER_ID) throw new Error('META_BUSINESS_MANAGER_ID no configurado');
    return config.META_BUSINESS_MANAGER_ID;
  }

  private get sdk(): MetaSdkService {
    return new MetaSdkService(this.token);
  }

  /** Retorna todas las páginas del BM (propias + clientes) */
  async getPages(): Promise<BmPage[]> {
    return (await this.sdk.getBusinessPages(this.bmId))
      .map(p => ({
        id:            p.id,
        name:          p.name || p.id,
        ig_account_id: p.instagram_business_account?.id,
        ig_username:   p.instagram_business_account?.username,
      }));
  }

  /** Retorna todas las cuentas publicitarias del BM */
  async getAdAccounts(): Promise<BmAdAccount[]> {
    return (await this.sdk.getBusinessAdAccounts(this.bmId))
      .map(a => ({ id: a.id, name: a.name || a.id, account_id: a.account_id || a.id.replace(/^act_/, '') }));
  }

  /**
   * Asigna una página del BM a una marca, reemplazando la asignación anterior.
   * Usa el system token para el page_token (no expira como los user tokens).
   */
  async assignToBrand(params: {
    brandId:      string;
    pageId:       string;
    pageName:     string;
    igAccountId?: string;
    igUsername?:  string;
    adAccountId?: string;
  }): Promise<void> {
    // Obtener el page token específico para esta página usando el system token
    let pageToken = this.token;
    try {
      pageToken = await this.sdk.getPageAccessToken(params.pageId) || this.token;
    } catch (e: any) {
      logger.warn(`BM: no se pudo obtener page token para ${params.pageId}, usando system token: ${e.message}`);
    }

    // Eliminar asignaciones previas de esta página en otras marcas para evitar duplicados
    const existing = await MetaAccountRepository.findByPageId(params.pageId);
    if (existing) {
      await MetaAccountRepository.delete(existing.id);
    }

    await MetaAccountRepository.upsert({
      brandId:       params.brandId,
      page_id:       params.pageId,
      page_name:     params.pageName,
      page_token:    pageToken,
      ig_account_id: params.igAccountId,
      ig_username:   params.igUsername,
      ad_account_id: params.adAccountId,
      scope:         'bm_system_user',
    });

    await SocialAccountRepository.upsert({
      brandId:         params.brandId,
      network:         'facebook',
      external_id:     params.pageId,
      display_name:    params.pageName,
      access_token:    pageToken,
      source:          'bm_system_user',
      ad_account_id:   params.adAccountId,
    });

    if (params.igAccountId) {
      const fbAccount = await SocialAccountRepository.findByNetworkAndExternalId('facebook', params.pageId);
      await SocialAccountRepository.upsert({
        brandId:           params.brandId,
        network:           'instagram',
        external_id:       params.igAccountId,
        display_name:      params.igUsername ? `@${params.igUsername}` : params.igAccountId,
        username:          params.igUsername,
        access_token:      pageToken,
        source:            'bm_system_user',
        parent_account_id: fbAccount?.id,
      });
    }

    logger.info(`BM: página ${params.pageName} (${params.pageId}) asignada a brand ${params.brandId}`);
  }
}
