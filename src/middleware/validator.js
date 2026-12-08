'use strict';
const { validationResult } = require('express-validator');
const { sanitizeText, isValidHost } = require('../utils/sanitizer');
const { normalizeAccessCode } = require('../utils/accessCode');

function runValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      ok: false,
      error: 'Validasi gagal',
      details: errors.array().map((e) => ({ field: e.path, msg: e.msg })),
    });
  }
  next();
}

/** Normalisasi + sanitasi input registry */
function sanitizeRegistryInput(req, _res, next) {
  if (req.body.school_name) req.body.school_name = sanitizeText(req.body.school_name, 150);
  if (req.body.contact_email) req.body.contact_email = sanitizeText(req.body.contact_email, 150);
  if (req.body.domain) {
    const d = String(req.body.domain).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    req.body.domain = d;
    req._domainValid = isValidHost(d);
  }
  if (req.body.access_code) req.body.access_code = normalizeAccessCode(req.body.access_code);
  next();
}

module.exports = { runValidation, sanitizeRegistryInput };