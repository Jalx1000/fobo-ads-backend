import express, { Application } from 'express';
import path from 'path';
import cors from 'cors';
import { MetaController } from './modules/meta/meta.controller';
import { TiktokController } from './modules/tiktok/tiktok.controller';
import { MetricsController } from './modules/metrics/metrics.controller';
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

  // Rutas de Sincronización
  app.get('/meta/sync', metaController.getMetrics);
  app.get('/tiktok/sync', tiktokController.getMetrics);

  // Rutas de Métricas para el Dashboard
  app.get('/metrics', metricsController.getMetrics);
  app.get('/metrics/summary', metricsController.getSummary);
  app.get('/metrics/organic', metricsController.getOrganicMetrics);

  return app;
};
