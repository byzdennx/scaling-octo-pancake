'use strict';
const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const general = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Terlalu banyak permintaan. Coba lagi nanti.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,                       // 10 percobaan per 15 menit
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { ok: false, error: 'Terlalu banyak percobaan login.' },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: { ok: false, error: 'Batas pengajuan whitelist tercapai.' },
});

const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,                       // aplikasi mobile bisa sering cek
  message: { ok: false, error: 'Terlalu banyak verifikasi.' },
});

module.exports = { general, loginLimiter, registerLimiter, verifyLimiter };