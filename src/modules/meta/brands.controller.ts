import { Request, Response } from 'express';
import { prisma } from '../../core/database/prisma.service';
import { MetaAccountRepository } from './meta.account.repository';

export class BrandsController {
  /**
   * GET /brands
   * Lista todas las marcas con estado de sus cuentas Meta conectadas.
   */
  public list = async (req: Request, res: Response): Promise<void> => {
    const { agency } = req.query;

    const brands = await prisma.brand.findMany({
      where: {
        active: true,
        ...(agency ? { agency: { equals: agency as string } } : {}),
      },
      include: { metaAccounts: true },
      orderBy: [{ agency: 'asc' }, { name: 'asc' }],
    });

    const result = brands.map(b => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      agency: b.agency,
      meta: {
        connected: b.metaAccounts.length > 0,
        accounts: b.metaAccounts.map(a => ({
          id: a.id,
          page_id: a.page_id,
          page_name: a.page_name,
          ig_account_id: a.ig_account_id,
          ig_username: a.ig_username,
          ad_account_id: a.ad_account_id,
          last_synced_at: a.last_synced_at,
          token_status: tokenStatus(a.page_token_expires_at),
        })),
      },
    }));

    res.json(result);
  };

  /**
   * GET /brands/:slugOrId
   * Detalle de una marca por slug o UUID.
   */
  public get = async (req: Request, res: Response): Promise<void> => {
    const { slugOrId } = req.params;

    const brand = await prisma.brand.findFirst({
      where: {
        OR: [{ id: slugOrId as string }, { slug: slugOrId as string }],
      },
      include: { metaAccounts: true },
    });

    if (!brand) {
      res.status(404).json({ error: `Marca "${slugOrId}" no encontrada` });
      return;
    }

    const accounts = (brand as any).metaAccounts ?? [];

    res.json({
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      agency: brand.agency,
      meta: {
        connected: accounts.length > 0,
        accounts: accounts.map((a: any) => ({
          id: a.id,
          page_id: a.page_id,
          page_name: a.page_name,
          ig_account_id: a.ig_account_id,
          ig_username: a.ig_username,
          ad_account_id: a.ad_account_id,
          last_synced_at: a.last_synced_at,
          connected_at: a.connected_at,
          token_status: tokenStatus(a.page_token_expires_at),
          token_expires_at: a.page_token_expires_at,
        })),
      },
    });
  };
}

function tokenStatus(expiresAt: Date | null): 'valid' | 'expiring_soon' | 'expired' | 'unknown' {
  if (!expiresAt) return 'unknown';
  const remaining = expiresAt.getTime() - Date.now();
  if (remaining <= 0) return 'expired';
  if (remaining < 7 * 24 * 60 * 60 * 1000) return 'expiring_soon';
  return 'valid';
}
