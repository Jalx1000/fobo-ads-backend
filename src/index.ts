import { createApp } from './app';
import { config } from './core/config/env.config';
import { logger } from './core/utils/logger';

const startServer = async () => {
  try {
    const app = await createApp();
    const port = config.PORT;

    app.listen(port, () => {
      logger.info(`🚀 Server running on http://localhost:${port}`);
      logger.info(`Environment: ${config.NODE_ENV}`);
    });
  } catch (error: any) {
    logger.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
};

startServer();
