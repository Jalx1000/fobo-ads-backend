import { createApp } from './app';
import { config } from './core/config/env.config';
import { logger } from './core/utils/logger';
import { GoogleAuthService } from './modules/google/google.auth.service';

const GOOGLE_TOKEN_REFRESH_INTERVAL_MS = 30 * 60 * 1000; // 30 minutos

const startServer = async () => {
  try {
    const app = await createApp();
    const port = config.PORT;

    app.listen(port, () => {
      logger.info(`🚀 Server running on http://localhost:${port}`);
      logger.info(`Environment: ${config.NODE_ENV}`);
    });

    // Cron: refrescar tokens de Google Analytics cada 30 minutos
    const googleAuthService = new GoogleAuthService();
    const runGoogleTokenRefresh = async () => {
      try {
        const result = await googleAuthService.refreshAllExpiring();
        if (result.refreshed > 0 || result.errors > 0) {
          logger.info(`[Cron Google tokens] refreshed=${result.refreshed} errors=${result.errors} total=${result.total}`);
        }
      } catch (e: any) {
        logger.error(`[Cron Google tokens] failed: ${e.message}`);
      }
    };

    // Ejecutar inmediatamente al arrancar y luego cada 30 min
    runGoogleTokenRefresh();
    setInterval(runGoogleTokenRefresh, GOOGLE_TOKEN_REFRESH_INTERVAL_MS);

  } catch (error: any) {
    logger.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
};

startServer();
