import express, { Application } from 'express';
import path from 'path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { AccountsController } from './modules/accounts/accounts.controller';
import { MetaController } from './modules/meta/meta.controller';
import { MetaAuthController } from './modules/meta/meta.auth.controller';
import { MetaBmController } from './modules/meta/meta.bm.controller';
import { MetaMetricsController } from './modules/meta-metrics/meta-metrics.controller';
import { BrandsController } from './modules/meta/brands.controller';
import { TiktokController } from './modules/tiktok/tiktok.controller';
import { TiktokAuthController } from './modules/tiktok/tiktok.auth.controller';
import { TiktokBusinessAuthController } from './modules/tiktok-business/tiktok-business.auth.controller';
import { TiktokBusinessController } from './modules/tiktok-business/tiktok-business.controller';
import { TiktokBusinessMetricsController } from './modules/tiktok-business-metrics/tiktok-metrics.controller';
import { MetricsController } from './modules/metrics/metrics.controller';
import { MetricsGeoController } from './modules/metrics/metrics.geo.controller';
import { PostsController } from './modules/posts/posts.controller';
import { GoogleAuthController } from './modules/google/google.auth.controller';
import { GoogleMetricsController } from './modules/google-metrics/google-metrics.controller';
import { ReportsController } from './modules/reports/reports.controller';
import { connectDB } from './core/database/prisma.service';

export const createApp = async (): Promise<Application> => {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(cookieParser());
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '../public')));

  // Conectar Base de Datos
  await connectDB();

  // Inicializar Controladores
  const accountsController = new AccountsController();
  const metaController = new MetaController();
  const metaAuthController = new MetaAuthController();
  const metaBmController = new MetaBmController();
  const metaMetricsController = new MetaMetricsController();
  const brandsController = new BrandsController();
  const tiktokController = new TiktokController();
  const tiktokAuthController = new TiktokAuthController();
  const tiktokBusinessAuthController = new TiktokBusinessAuthController();
  const tiktokBusinessController = new TiktokBusinessController();
  const tiktokBusinessMetricsController = new TiktokBusinessMetricsController();
  const metricsController = new MetricsController();
  const metricsGeoController = new MetricsGeoController();
  const postsController = new PostsController();

  // Accounts (Social Accounts unificado)
  app.get('/accounts', accountsController.getAll);
  app.post('/accounts/discover', accountsController.discover);
  app.post('/accounts/:id/assign', accountsController.assign);
  app.post('/accounts/:id/unassign', accountsController.unassign);
  app.post('/accounts/:id/refresh', accountsController.refreshToken);
  app.delete('/accounts/:id', accountsController.delete);
  app.post('/cron/tokens/refresh', accountsController.cronRefreshTokens);

  // Brands
  app.get('/brands', brandsController.list);
  app.get('/brands/:slugOrId', brandsController.get);

  // Meta Sync
  app.get('/meta/sync', metaController.syncBusiness);
  app.get('/meta/sync/business', metaController.syncBusiness);

  // Meta Metrics (SDK + tabla dedicada meta_metrics)
  app.get('/meta-metrics/brands', metaMetricsController.brands);
  app.get('/meta-metrics/report', metaMetricsController.report);
  app.get('/meta-metrics/geo', metaMetricsController.geo);
  app.get('/meta-metrics/devices', metaMetricsController.devices);
  app.post('/meta-metrics/sync', metaMetricsController.sync);
  app.get('/meta-metrics/adsets', metaMetricsController.getAdsets);
  app.get('/meta-metrics/ads', metaMetricsController.getAds);
  app.get('/meta-metrics/brands/:brandId/config', metaMetricsController.getConfig);
  app.post('/meta-metrics/brands/:brandId/config', metaMetricsController.saveConfig);
  app.get('/meta-metrics/brands/:brandId/actions', metaMetricsController.getAvailableActions);

  // Meta OAuth (por marca)
  app.get('/meta/auth', metaAuthController.login);
  app.get('/auth/meta/callback', metaAuthController.callback);
  app.get('/meta/accounts', metaAuthController.getAccounts);
  app.delete('/meta/accounts/:accountId', metaAuthController.deleteAccount);
  app.get('/meta/pages/pending', metaAuthController.getPendingPages);
  app.post('/meta/pages/confirm', metaAuthController.confirmPages);
  app.post('/meta/auth/sdk-token', metaAuthController.handleSdkToken);

  // Meta Business Manager
  app.get('/meta/bm/pages', metaBmController.getPages);
  app.get('/meta/bm/adaccounts', metaBmController.getAdAccounts);
  app.post('/meta/bm/assign', metaBmController.assign);

  // TikTok API (Información de cuenta y métricas)
  app.get('/tiktok/accounts', tiktokController.getAccounts);
  app.get('/tiktok/profile',  tiktokController.getProfile);
  app.get('/tiktok/profile/history', tiktokController.getProfileHistory);
  app.get('/tiktok/videos',   tiktokController.getVideos);

  // TikTok Login Kit (OAuth)
  app.get('/tiktok/auth', tiktokAuthController.login);
  app.get('/auth/callback', tiktokAuthController.callback);
  app.post('/tiktok/auth/refresh', tiktokAuthController.refresh);
  app.post('/tiktok/auth/revoke', tiktokAuthController.revoke);
  app.get('/tiktok/auth/qr', tiktokAuthController.qrStart);
  app.get('/tiktok/auth/qr/check', tiktokAuthController.qrCheck);

  // TikTok Ads legacy sync disabled: use the SDK-backed /tiktok-business/sync flow.
  app.get('/tiktok/sync', (_req, res) => {
    res.status(410).json({ error: 'TikTok Ads legacy sync is disabled. Use POST /tiktok-business/sync.' });
  });
  app.get('/tiktok/ads/top', tiktokController.getTopAds);

  // TikTok Business API SDK (TikTok Ads)
  app.get('/tiktok-business/auth', tiktokBusinessAuthController.login);
  app.get('/auth/tiktok-account-holder/callback', tiktokBusinessAuthController.callback);
  app.get('/tiktok-business/accounts', tiktokBusinessController.accounts);
  app.post('/tiktok-business/sync', tiktokBusinessMetricsController.sync);
  app.post('/tiktok-business/cron/daily', tiktokBusinessMetricsController.cronDaily);

  // TikTok Business Metrics (tabla dedicada tiktok_business_metrics)
  app.get('/tiktok-business-metrics', tiktokBusinessMetricsController.getMetrics);
  app.get('/tiktok-business-metrics/summary', tiktokBusinessMetricsController.getSummary);
  app.get('/tiktok-business-metrics/daily', tiktokBusinessMetricsController.getDaily);
  app.get('/tiktok-business-metrics/campaigns', tiktokBusinessMetricsController.getCampaigns);
  app.post('/tiktok-business-metrics/sync', tiktokBusinessMetricsController.sync);
  app.post('/tiktok-business-metrics/cron/daily', tiktokBusinessMetricsController.cronDaily);

  // TikTok Cron (sync diaria de perfiles vinculados)
  app.post('/tiktok/cron/daily', tiktokController.runDailyCron);

  app.get('/posts/clients', postsController.clients);
  app.get('/posts/sync', postsController.syncPosts);

  // Google Analytics OAuth
  const googleAuthController = new GoogleAuthController();
  app.get('/google/auth', googleAuthController.login);
  app.get('/auth/google/analytics/callback', googleAuthController.callback);
  app.post('/google/auth/refresh', googleAuthController.refresh);
  app.post('/google/auth/refresh-all', googleAuthController.refreshAll);
  app.delete('/google/auth/revoke', googleAuthController.revoke);
  app.patch('/google/auth/property', googleAuthController.updateProperty);
  app.get('/google/accounts', googleAuthController.getAccounts);
  app.get('/google/auth/properties', googleAuthController.listProperties);
  app.get('/google/accounts/:google_user_id/properties', googleAuthController.getPropertiesByAccount);

  // Google Analytics Metrics (ETL + read)
  const googleMetricsController = new GoogleMetricsController();
  app.get('/google-metrics',         googleMetricsController.getMetrics);
  app.get('/google-metrics/summary', googleMetricsController.getSummary);
  app.get('/google-metrics/sources', googleMetricsController.getSources);
  app.get('/google-metrics/sync',    googleMetricsController.sync);
  app.get('/google-metrics/geo',     googleMetricsController.getGeoMetrics);
  app.get('/google-metrics/devices', googleMetricsController.getDeviceMetrics);

  // Meta Cron
  app.post('/meta/cron/daily', metaController.cronDaily);

  // Rutas de Métricas para el Dashboard
  app.get('/metrics/report', metricsController.getReport);
  app.get('/metrics/clients', metricsController.getClients);
  app.get('/metrics', metricsController.getMetrics);
  app.get('/metrics/summary', metricsController.getSummary);
  app.get('/metrics/organic', metricsController.getOrganicMetrics);
  app.get('/metrics/posts', metricsController.getPosts);
  app.get('/metrics/geo', metricsGeoController.getByCountry);
  app.get('/metrics/devices', metricsGeoController.getByDevice);

  // --- SPA ROUTING HANDLER ---
  // Servir el Dashboard para cualquier ruta que no sea de API
  const dashboardPath = path.join(__dirname, '../public/dashboard/index.html');
  
  // Reports
  app.get('/reports/:brandId', ReportsController.getReport);
  app.get('/reports/:brandId/goals', ReportsController.getGoals);
  app.post('/reports/:brandId/goals', ReportsController.saveGoals);
  app.post('/reports/:brandId/analyze', ReportsController.analyze);

  app.get(['/', '/ads', '/publicaciones', '/tiktok', '/tiktok-ads', '/marcas', '/cuentas', '/informe', '/analytics'], (req, res) => {
    res.sendFile(dashboardPath);
  });

  // Redirección de seguridad para rutas desconocidas al dashboard
  app.use((req, res, next) => {
    if (!req.path.startsWith('/metrics') && !req.path.startsWith('/meta') && !req.path.startsWith('/tiktok') && !req.path.startsWith('/auth') && !req.path.startsWith('/google') && !req.path.startsWith('/google-metrics') && !req.path.startsWith('/accounts') && !req.path.startsWith('/brands') && !req.path.startsWith('/posts') && !req.path.startsWith('/reports')) {
      return res.status(200).sendFile(dashboardPath);
    }
    next();
  });

  return app;
};
