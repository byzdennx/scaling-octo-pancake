'use strict';
const app = require('./app');
const env = require('./config/env');
const { sequelize } = require('./models');
const logger = require('./utils/logger');

(async () => {
  try {
    await sequelize.authenticate();
    logger.info('Database terhubung.');
    app.listen(env.port, () => logger.info(`Server pusat berjalan di port ${env.port}`));
  } catch (e) {
    logger.error(`Gagal bootstrap: ${e.message}`);
    process.exit(1);
  }
})();

process.on('SIGTERM', async () => { await sequelize.close(); process.exit(0); });