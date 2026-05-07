import { prisma } from '../../core/database/prisma.service';

export interface GoogleAccountData {
  google_user_id: string;
  client: string;
  email?: string;
  access_token: string;
  refresh_token: string;
  token_expiry: Date;
  property_id: string;
  property_name?: string;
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
        property_id: data.property_id,
        property_name: data.property_name,
        ...(data.client && { client: data.client }),
      },
    });
  }

  static async findByGoogleUserId(google_user_id: string) {
    return prisma.googleAccount.findUnique({ where: { google_user_id } });
  }

  static async findByClient(client: string) {
    return prisma.googleAccount.findMany({ where: { client } });
  }

  static async findByPropertyId(property_id: string) {
    return prisma.googleAccount.findFirst({ where: { property_id } });
  }

  static async findAll() {
    return prisma.googleAccount.findMany({
      orderBy: { created_at: 'desc' },
    });
  }

  static async deleteByGoogleUserId(google_user_id: string) {
    return prisma.googleAccount.delete({ where: { google_user_id } });
  }
}
