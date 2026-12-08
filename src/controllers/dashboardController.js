'use strict';
const { SchoolRegistry, TelemetryInstance, AuditLog } = require('../models');
const { sequelize } = require('../models');

async function stats(_req, res, next) {
  try {
    const [totalSchools, approved, pending, suspended] = await Promise.all([
      SchoolRegistry.count(),
      SchoolRegistry.count({ where: { status: 'approved' } }),
      SchoolRegistry.count({ where: { status: 'pending' } }),
      SchoolRegistry.count({ where: { status: 'suspended' } }),
    ]);
    const totalInstances = await TelemetryInstance.count();
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const activeInstances = await TelemetryInstance.count({
      where: { last_ping_at: { [require('sequelize').Op.gte]: since24h } },
    });
    res.json({
      ok: true,
      data: {
        schools: { total: totalSchools, approved, pending, suspended },
        instances: { total: totalInstances, active_24h: activeInstances },
      },
    });
  } catch (e) { next(e); }
}

async function auditLogs(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '50', 10));
    const { count, rows } = await AuditLog.findAndCountAll({
      order: [['createdAt', 'DESC']],
      offset: (page - 1) * limit, limit,
    });
    res.json({ ok: true, data: rows, meta: { page, limit, total: count } });
  } catch (e) { next(e); }
}

async function health(_req, res) {
  try {
    await sequelize.authenticate();
    res.json({ ok: true, status: 'healthy', db: 'connected', time: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, status: 'unhealthy', db: 'disconnected' });
  }
}

module.exports = { stats, auditLogs, health };