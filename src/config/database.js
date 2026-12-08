'use strict';
const { Sequelize } = require('sequelize');
const env = require('./env');
const logger = require('../utils/logger');

let sequelize;

if (env.db.url) {
  sequelize = new Sequelize(env.db.url, {
    dialect: env.db.dialect,
    dialectOptions: env.isProd && env.db.dialect === 'postgres'
      ? { ssl: { require: true, rejectUnauthorized: false } }
      : undefined,
    logging: env.isProd ? false : (msg) => logger.debug(msg),
    pool: { max: 10, min: 0, idle: 10000 },
  });
} else if (env.db.dialect === 'sqlite') {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: env.db.storage,
    logging: false,
  });
} else {
  sequelize = new Sequelize(env.db.name, env.db.user, env.db.pass, {
    host: env.db.host,
    port: env.db.port,
    dialect: env.db.dialect,
    logging: env.isProd ? false : (msg) => logger.debug(msg),
    pool: { max: 10, min: 0, idle: 10000 },
  });
}

module.exports = sequelize;