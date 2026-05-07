import { prisma } from '../../core/database/prisma.service';

export interface GoogleAccountData {
  google_user_id: string;
  client: string;
  email?: string;
  access_token: string;
  refresh_token: string;
  token_expiry: Date;
  scope: string;
}

export class GoogleAuthRepository {
  static async saveAccount(data: GoogleAccountData) {
    return prisma.googleAccount.upsert({
      where: { google_user_id: data.google_user_id },
      create: data,
      update: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        token_expiry: data.token_expiry,
        scope: data.scope,
        email: data.email,
        ...(data.client && { client: data.client }),
      },
    });
  }

  static async findByGoogleUserId(google_user_id: string) {
    return prisma.googleAccount.findUnique({ where: { google_user_id } });
  }

  static async findByClient(client: string) {
    return prisma.googleAccount.findMany({
      where: { client },
      include: {
        _count: {
          select: {
            properties: { where: { is_active: true } },
          },
        },
        properties: {
          where: { is_active: true },
          select: { property_id: true, property_name: true },
        },
      },
    });
  }

  static async findAll() {
    return prisma.googleAccount.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        _count: {
          select: {
            properties: { where: { is_active: true } },
          },
        },
        properties: {
          where: { is_active: true },
          select: { property_id: true, property_name: true },
        },
      },
    });
  }

  static async deleteByGoogleUserId(google_user_id: string) {
    return prisma.googleAccount.delete({ where: { google_user_id } });
  }

  // --- Property management ---

  static async upsertProperty(data: {
    google_user_id: string;
    property_id: string;
    property_name?: string;
  }): Promise<void> {
    await prisma.googleAnalyticsProperty.upsert({
      where: {
        google_user_id_property_id: {
          google_user_id: data.google_user_id,
          property_id: data.property_id,
        },
      },
      create: {
        google_user_id: data.google_user_id,
        property_id: data.property_id,
        property_name: data.property_name,
        is_active: true,
      },
      update: {
        property_name: data.property_name,
        // Keep is_active as-is on update so user toggles are preserved
      },
    });
  }

  static async findPropertiesByGoogleUserId(google_user_id: string) {
    return prisma.googleAnalyticsProperty.findMany({
      where: { google_user_id },
      orderBy: [{ is_active: 'desc' }, { property_name: 'asc' }],
    });
  }

  static async setPropertyActive(
    google_user_id: string,
    property_id: string,
    is_active: boolean,
  ): Promise<void> {
    await prisma.googleAnalyticsProperty.updateMany({
      where: { google_user_id, property_id },
      data: { is_active },
    });
  }

  static async findActiveProperties(google_user_id: string) {
    return prisma.googleAnalyticsProperty.findMany({
      where: { google_user_id, is_active: true },
      orderBy: { property_name: 'asc' },
    });
  }

  static async findPropertyByPropertyId(property_id: string) {
    return prisma.googleAnalyticsProperty.findFirst({
      where: { property_id },
      include: { account: true },
    });
  }
}
