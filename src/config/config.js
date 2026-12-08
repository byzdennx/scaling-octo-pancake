'use strict';
require('dotenv').config();
const e = process.env;

module.exports = {
  development: { use_env_variable: 'DATABASE_URL', dialect: e.DB_DIALECT || 'sqlite', storage: e.DB_STORAGE || './data/myexam_central.sqlite' },
  production:  { use_env_variable: 'DATABASE_URL', dialect: e.DB_DIALECT || 'postgres' },
};