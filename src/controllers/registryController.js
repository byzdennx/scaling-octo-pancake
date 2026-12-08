'use strict';
const { SchoolRegistry, AuditLog } = require('../models');
const { generateAccessCode, normalizeAccessCode } = require('../utils/accessCode');
const { sanitizeText } = require('../utils/sanitizer');
const env = require('../config/env');

/* ============ PENGAJUAN WHITELIST (publik) ============ */
async function registerSchool(req, res, next) {
  try {
    if (!req._domainValid) {
      return res.status(422).json({ ok: false, error: 'Domain tidak valid (format host saja, tanpa http://)' });
    }
    const { school_name, domain, contact_email } = req.body;
    const access_code = normalizeAccessCode(req.body.access_code) || generateAccessCode();
    const base_url = `https://${domain}`;

    // Tolak domain server pusat sendiri
    const hostPusat = req.hostname;
    if (domain === hostPusat) {
      return res.status(422).json({ ok: false, error: 'Domain tidak boleh memakai domain server pusat' });
    }

    const existing = await SchoolRegistry.findOne({ where: { domain } });
    if (existing) {
      return res.status(409).json({
        ok: false,
        error: 'Domain sudah terdaftar',
        data: { access_code: existing.access_code, status: existing.status },
      });
    }

    const row = await SchoolRegistry.create({
      school_name, domain, access_code, base_url,
      contact_email: contact_email || null,
      status: 'pending',
    });

    await AuditLog.create({
      actor: 'public', action: 'REGISTRY_SUBMIT',
      resource: 'SchoolRegistry', resource_id: row.id, ip_address: req.ip,
      detail: { school_name, domain },
    });

    res.status(201).json({
      ok: true,
      message: 'Pengajuan diterima. Menunggu persetujuan admin pusat.',
      data: { id: row.id, access_code: row.access_code, status: row.status },
    });
  } catch (e) { next(e); }
}

/* ============ VERIFIKASI UNTUK APLIKASI ANDROID ============ */
async function verifyByAccessCode(req, res, next) {
  try {
    const code = normalizeAccessCode(req.params.code);
    if (!code) return res.status(400).json({ ok: false, error: 'Kode akses tidak valid' });

    const row = await SchoolRegistry.findOne({ where: { access_code: code } });
    if (!row) return res.status(404).json({ ok: false, error: 'Kode akses tidak ditemukan' });

    if (row.status !== 'approved') {
      return res.status(403).json({
        ok: false,
        error: `Sekolah belum aktif (status: ${row.status})`,
        data: { status: row.status },
      });
    }

    await row.update({ last_seen_at: new Date() });

    res.json({
      ok: true,
      data: {
        school_name: row.school_name,
        base_url: row.base_url,
        domain: row.domain,
        access_code: row.access_code,
        status: row.status,
        verified_at: row.verified_at,
      },
    });
  } catch (e) { next(e); }
}

/* ============ ADMIN: LIST / DETAIL / APPROVE ============ */
async function listSchools(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, parseInt(req.query.limit || '20', 10));
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.q) {
      // Pencarian sederhana tanpa regex kompleks
      const q = sanitizeText(req.query.q, 60);
      const { Op } = require('sequelize');
      where[Op.or] = [
        { school_name: { [Op.iLike]: `%${q}%` } },
        { domain: { [Op.iLike]: `%${q}%` } },
      ];
    }
    const { count, rows } = await SchoolRegistry.findAndCountAll({
      where, order: [['createdAt', 'DESC']],
      offset: (page - 1) * limit, limit,
    });
    res.json({ ok: true, data: rows, meta: { page, limit, total: count } });
  } catch (e) { next(e); }
}

async function getSchool(req, res, next) {
  try {
    const row = await SchoolRegistry.findByPk(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'Tidak ditemukan' });
    res.json({ ok: true, data: row });
  } catch (e) { next(e); }
}

async function setStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['approved', 'suspended', 'rejected', 'pending'].includes(status)) {
      return res.status(422).json({ ok: false, error: 'Status tidak valid' });
    }
    const row = await SchoolRegistry.findByPk(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'Tidak ditemukan' });

    const patch = { status };
    if (status === 'approved') patch.verified_at = new Date();
    await row.update(patch);

    await AuditLog.create({
      actor: req.admin.username, action: `REGISTRY_${status.toUpperCase()}`,
      resource: 'SchoolRegistry', resource_id: row.id, ip_address: req.ip,
      detail: { domain: row.domain },
    });
    res.json({ ok: true, data: row });
  } catch (e) { next(e); }
}

async function updateSchool(req, res, next) {
  try {
    const row = await SchoolRegistry.findByPk(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'Tidak ditemukan' });
    const patch = {};
    if (req.body.school_name) patch.school_name = sanitizeText(req.body.school_name, 150);
    if (req.body.base_url) patch.base_url = sanitizeText(req.body.base_url, 500);
    if (req.body.notes) patch.notes = sanitizeText(req.body.notes, 2000);
    await row.update(patch);
    await AuditLog.create({
      actor: req.admin.username, action: 'REGISTRY_UPDATE',
      resource: 'SchoolRegistry', resource_id: row.id, ip_address: req.ip,
    });
    res.json({ ok: true, data: row });
  } catch (e) { next(e); }
}

async function deleteSchool(req, res, next) {
  try {
    const row = await SchoolRegistry.findByPk(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'Tidak ditemukan' });
    await row.destroy();
    await AuditLog.create({
      actor: req.admin.username, action: 'REGISTRY_DELETE',
      resource: 'SchoolRegistry', resource_id: req.params.id, ip_address: req.ip,
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
}

module.exports = {
  registerSchool, verifyByAccessCode,
  listSchools, getSchool, setStatus, updateSchool, deleteSchool,
};