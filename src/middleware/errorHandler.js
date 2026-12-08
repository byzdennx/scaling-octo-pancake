'use strict';
const logger = require('../utils/logger');
const env = require('../config/env');

function notFound(req, res) {
  res.status(404).json({ ok: false, error: 'Endpoint tidak ditemukan' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  logger.error({ message: err.message, stack: err.stack, path: req.path });
  if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError') {
    return res.status(422).json({
      ok: false,
      error: 'Validasi data gagal',
      details: err.errors?.map((e) => e.message),
    });
  }
  res.status(err.status || 500).json({
    ok: false,
    error: env.isProd ? 'Terjadi kesalahan server' : err.message,
  });
}

module.exports = { notFound, errorHandler };