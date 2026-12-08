'use strict';
require('dotenv').config();

const REQUIRED = ['JWT_SECRET', 'COOKIE_SECRET'];

function validate() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  if (missing.length) {
    // eslint-disable-next-line no-console
    console.error(`[ENV] Variabel wajib belum di-set: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (process.env.JWT_SECRET.length < 32) {
    console.error('[ENV] JWT_SECRET minimal 32 karakter.');
    process.exit(1);
  }
}

validate();

module.exports = {
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: parseInt(process.env.PORT || '8080', 10),
  trustProxy: parseInt(process.env.TRUST_PROXY || '0', 10),
  db: {
    dialect: process.env.DB_DIALECT || (process.env.DATABASE_URL ? 'postgres' : 'sqlite'),
    url: process.env.DATABASE_URL || null,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    pass: process.env.DB_PASS,
    storage: process.env.DB_STORAGE || './data/myexam_central.sqlite',
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expires: process.env.JWT_EXPIRES || '8h',
  },
  cookieSecret: process.env.COOKIE_SECRET,
  admin: {
    username: process.env.DEFAULT_ADMIN_USER || 'superadmin',
    password: process.env.DEFAULT_ADMIN_PASS || 'ChangeMe!2025',
    email: process.env.DEFAULT_ADMIN_EMAIL || 'admin@myexam.local',
  },
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  rateLimit: {
    windowMs: parseInt(process.env.RL_WINDOW_MS || '900000', 10),
    max: parseInt(process.env.RL_MAX || '100', 10),
  },
  telemetryToken: process.env.TELEMETRY_SHARED_TOKEN || '',
};