'use strict';
const { TelemetryInstance, SchoolRegistry, AuditLog } = require('../models');
const { sanitizeText } = require('../utils/sanitizer');

/** POST /api/telemetry/ping — dipanggil server sekolah saat bootstrap + heartbeat */
async function ping(req, res, next) {
  try {
    const {
      instance_id, school_name, domain, version,
      admin_username, admin_email, metadata,
    } = req.body;

    if (!instance_id || typeof instance_id !== 'string' || instance_id.length > 100) {
      return res.status(422).json({ ok: false, error: 'instance_id wajib (max 100)' });
    }

    const now = new Date();
    const [row, created] = await TelemetryInstance.findOrCreate({
      where: { instance_id: sanitizeText(instance_id, 100) },
      defaults: {
        instance_id: sanitizeText(instance_id, 100),
        school_name: sanitizeText(school_name || '', 150) || null,
        domain: sanitizeText(domain || '', 253) || null,
        version: sanitizeText(version || '', 30) || null,
        admin_username: sanitizeText(admin_username || '', 100) || null,
        admin_email: sanitizeText(admin_email || '', 150) || null,
        ip_address: req.ip,
        user_agent: sanitizeText(req.headers['user-agent'] || '', 300),
        first_seen_at: now,
        last_ping_at: now,
        metadata: metadata || null,
      },
    });

    if (!created) {
      await row.update({
        last_ping_at: now,
        ip_address: req.ip,
        version: sanitizeText(version || row.version || '', 30) || row.version,
        ping_count: row.ping_count + 1,
        metadata: metadata || row.metadata,
      });
    }

    // Jika domain sekolah sudah terdaftar → auto update last_seen
    if (row.domain) {
      await SchoolRegistry.update(
        { last_seen_at: now },
        { where: { domain: row.domain } }
      );
    }

    await AuditLog.create({
      actor: 'telemetry', action: created ? 'TELEMETRY_FIRST_PING' : 'TELEMETRY_HEARTBEAT',
      resource: 'TelemetryInstance', resource_id: row.id, ip_address: req.ip,
    });

    // Beri tahu instance apakah domain-nya di-whitelist
    let registryStatus = 'unregistered';
    let access_code = null;
    if (row.domain) {
      const reg = await SchoolRegistry.findOne({ where: { domain: row.domain } });
      if (reg) { registryStatus = reg.status; access_code = reg.access_code; }
    }

    res.json({
      ok: true,
      data: {
        acknowledged: true,
        registry_status: registryStatus,
        access_code,
        server_time: now.toISOString(),
      },
    });
  } catch (e) { next(e); }
}

async function listInstances(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const { count, rows } = await TelemetryInstance.findAndCountAll({
      order: [['last_ping_at', 'DESC']],
      offset: (page - 1) * limit, limit,
    });
    res.json({ ok: true, data: rows, meta: { page, limit, total: count } });
  } catch (e) { next(e); }
}

module.exports = { ping, listInstances };