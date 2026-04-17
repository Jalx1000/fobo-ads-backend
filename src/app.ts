import express, { Application } from 'express';
import cors from 'cors';
import { MetaController } from './modules/meta/meta.controller';
import { connectDB } from './core/database/prisma.service';

export const createApp = async (): Promise<Application> => {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());

  // Conectar Base de Datos
  await connectDB();

  // Inicializar Controladores
  const metaController = new MetaController();

  // Rutas
  app.get('/meta/metrics', metaController.getMetrics);

  return app;
};
