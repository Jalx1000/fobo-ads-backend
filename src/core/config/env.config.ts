import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('3000'),
  NODE_ENV: z.string().default('development'),
  DATABASE_URL: z.string(),
  META_ACCESS_TOKEN: z.string(),
  META_API_VERSION: z.string().default('v25.0'),
  META_AD_ACCOUNT_ID: z.string().default('act_10151888462264867'),
  TIKTOK_ACCESS_TOKEN: z.string().optional(),
  TIKTOK_ADVERTISER_ID: z.string().optional(),
  TIKTOK_CLIENT_KEY: z.string().optional(),
  TIKTOK_CLIENT_SECRET: z.string().optional(),
  TIKTOK_REDIRECT_URI: z.string().optional(),
  TIKTOK_SCOPES: z.string().default('user.info.basic'),
  TIKTOK_BUSINESS_APP_ID: z.string().optional(),
  TIKTOK_BUSINESS_CLIENT_KEY: z.string().optional(),
  TIKTOK_BUSINESS_CLIENT_SECRET: z.string().optional(),
  TIKTOK_BUSINESS_REDIRECT_URI: z.string().optional(),
  TIKTOK_BUSINESS_SCOPES: z.string().optional(),
  META_PAGE_ID: z.string().optional(),
  META_INSTAGRAM_BUSINESS_ID: z.string().optional(),
  META_BUSINESS_MANAGER_ID: z.string().optional(),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_REDIRECT_URI: z.string().default('https://reports.sofopolis.com/auth/meta/callback'),
  META_SYSTEM_USER_TOKEN: z.string().optional(),
  META_SYSTEM_USER_ID: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Invalid environment variables', _env.error.format());
  process.exit(1);
}

export const config = _env.data;
