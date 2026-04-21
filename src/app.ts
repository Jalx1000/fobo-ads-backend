import express, { Application } from 'express';
import path from 'path';
import cors from 'cors';
import { MetaController } from './modules/meta/meta.controller';
import { TiktokController } from './modules/tiktok/tiktok.controller';
import { MetricsController } from './modules/metrics/metrics.controller';
import { PostsController } from './modules/posts/posts.controller';
import { connectDB } from './core/database/prisma.service';

export const createApp = async (): Promise<Application> => {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '../public')));

  // Conectar Base de Datos
  await connectDB();

  // Inicializar Controladores
  const metaController = new MetaController();
  const tiktokController = new TiktokController();
  const metricsController = new MetricsController();
  const postsController = new PostsController();

  // Rutas de Sincronización
  app.get('/meta/sync', metaController.syncBusiness);
  app.get('/meta/sync/business', metaController.syncBusiness);
  app.get('/tiktok/sync', tiktokController.getMetrics);
  app.get('/posts/sync', postsController.syncPosts);

  // Rutas de Métricas para el Dashboard
  app.get('/metrics/clients', metricsController.getClients);
  app.get('/metrics', metricsController.getMetrics);
  app.get('/metrics/summary', metricsController.getSummary);
  app.get('/metrics/organic', metricsController.getOrganicMetrics);
  app.get('/metrics/posts', metricsController.getPosts);

  // --- SPA ROUTING HANDLER ---
  // Servir el Dashboard para cualquier ruta que no sea de API
  const dashboardPath = path.join(__dirname, '../public/dashboard/index.html');
  
  app.get(['/', '/ads', '/publicaciones'], (req, res) => {
    res.sendFile(dashboardPath);
  });

  // Redirección de seguridad para rutas desconocidas al dashboard
  app.use((req, res, next) => {
    if (!req.path.startsWith('/metrics') && !req.path.startsWith('/meta') && !req.path.startsWith('/tiktok')) {
      return res.status(200).sendFile(dashboardPath);
    }
    next();
  });

  return app;
};
