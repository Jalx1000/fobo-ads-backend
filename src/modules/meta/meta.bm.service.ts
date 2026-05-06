import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { MetaAccountRepository } from './meta.account.repository';

const GRAPH_BASE = `https://graph.facebook.com/${config.META_API_VERSION}`;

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

  /** Retorna todas las páginas del BM (propias + clientes) */
  async getPages(): Promise<BmPage[]> {
    const params = {
      access_token: this.token,
      fields: 'id,name,instagram_business_account{id,username}',
      limit: 200,
    };

    const [ownedRes, clientRes] = await Promise.all([
      axios.get(`${GRAPH_BASE}/${this.bmId}/owned_pages`, { params }).catch(() => ({ data: { data: [] } })),
      axios.get(`${GRAPH_BASE}/${this.bmId}/client_pages`, { params }).catch(() => ({ data: { data: [] } })),
    ]);

    const raw = [
      ...(ownedRes.data.data || []),
      ...(clientRes.data.data || []),
    ];

    // Eliminar duplicados por id
    const seen = new Set<string>();
    return raw
      .filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true; })
      .map(p => ({
        id:            p.id,
        name:          p.name,
        ig_account_id: p.instagram_business_account?.id,
        ig_username:   p.instagram_business_account?.username,
      }));
  }

  /** Retorna todas las cuentas publicitarias del BM */
  async getAdAccounts(): Promise<BmAdAccount[]> {
    const params = {
      access_token: this.token,
      fields: 'id,account_id,name',
      limit: 200,
    };

    const [ownedRes, clientRes] = await Promise.all([
      axios.get(`${GRAPH_BASE}/${this.bmId}/owned_ad_accounts`, { params }).catch(() => ({ data: { data: [] } })),
      axios.get(`${GRAPH_BASE}/${this.bmId}/client_ad_accounts`, { params }).catch(() => ({ data: { data: [] } })),
    ]);

    const raw = [
      ...(ownedRes.data.data || []),
      ...(clientRes.data.data || []),
    ];

    const seen = new Set<string>();
    return raw
      .filter(a => { if (seen.has(a.id)) return false; seen.add(a.id); return true; })
      .map(a => ({ id: a.id, name: a.name, account_id: a.account_id }));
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
      const res = await axios.get(`${GRAPH_BASE}/${params.pageId}`, {
        params: { access_token: this.token, fields: 'access_token' },
      });
      if (res.data.access_token) pageToken = res.data.access_token;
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

    logger.info(`BM: página ${params.pageName} (${params.pageId}) asignada a brand ${params.brandId}`);
  }
}
