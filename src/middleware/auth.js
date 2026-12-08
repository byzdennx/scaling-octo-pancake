'use strict';
const jwt = require('jsonwebtoken');
const env = require('../config/env');

function requireAdmin(req, res, next) {
  // Cookie HttpOnly dulu, fallback ke Authorization header
  let token = req.cookies?.myexam_central_token;
  const auth = req.headers.authorization;
  if (!token && auth && auth.startsWith('Bearer ')) token = auth.slice(7);

  if (!token) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  try {
    const payload = jwt.verify(token, env.jwt.secret);
    req.admin = payload;
    return next();
  } catch {
    return res.status(401).json({ ok: false, error: 'Token tidak valid/kedaluwarsa' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      return res.status(403).json({ ok: false, error: 'Akses ditolak' });
    }
    next();
  };
}

/** Telemetry endpoint: token statis opsional (server sekolah → pusat) */
function requireTelemetryToken(req, res, next) {
  if (!env.telemetryToken) return next();
  const t = req.headers['x-telemetry-token'];
  if (t !== env.telemetryToken) {
    return res.status(401).json({ ok: false, error: 'Token telemetry tidak valid' });
  }
  next();
}

module.exports = { requireAdmin, requireRole, requireTelemetryToken };