/*
 * ============================================================
 *  MyExam Server — Security Middleware
 *  Copyright (c) 2025 MyExam Owner. All Rights Reserved.
 * ============================================================
 *
 *  Strategi (praktik industri yang benar):
 *  - SQL Injection  -> dicegah 100% oleh parameterized query ($1,$2).
 *    Filter input hanya lapisan tambahan pada field IDENTITAS.
 *  - XSS            -> dicegah oleh output escaping (esc()) + CSP helmet.
 *    Field teks panjang (soal/essay) TIDAK dimutilasi agar soal
 *    pemrograman/kutipan tetap bisa disimpan.
 *  - Password       -> TIDAK disanitasi/diubah (hanya batas panjang),
 *    karena bcrypt + parameterized query membuat injeksi mustahil.
 */

const STRICT_ID_FIELDS = new Set(['email', 'nis', 'code', 'token', 'status', 'role', 'gender', 'type', 'difficulty', 'event_type', 'class_name']);
const RAW_FIELDS = new Set(['password', 'old_password', 'new_password']);
const TEXT_FIELDS = new Set(['question_text', 'explanation', 'description', 'answer', 'detail', 'options', 'text', 'message']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']); // anti prototype pollution

const MAX_DEFAULT = 2000;
const MAX_TEXT = 20000;
const MAX_RAW = 256;
const MAX_ID = 160;
const MAX_DEPTH = 8;
const MAX_ARRAY = 5000;
const MAX_KEYS = 300;

const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const SQLI_ID_PATTERN = /('|--|\/\*|\*\/|;|%27|%23|%3B)/i;

function cleanString(s, max) {
  return s.replace(CONTROL_CHARS, '').slice(0, max);
}

function sanitizeValue(key, value, depth) {
  if (value === null || value === undefined) return value;

  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`Angka tidak valid pada field "${key}".`);
    return value;
  }

  if (typeof value === 'string') {
    const k = String(key || '').toLowerCase();
    if (RAW_FIELDS.has(k)) {
      if (value.length > MAX_RAW) throw new Error(`Field ${k} terlalu panjang.`);
      return value; // password tidak diubah sama sekali
    }
    if (TEXT_FIELDS.has(k)) return cleanString(value, MAX_TEXT);
    if (STRICT_ID_FIELDS.has(k)) {
      const v = cleanString(value, MAX_ID).trim();
      if (SQLI_ID_PATTERN.test(v)) throw new Error(`Field "${k}" mengandung karakter tidak diizinkan.`);
      return v;
    }
    return cleanString(value, MAX_DEFAULT);
  }

  if (Array.isArray(value)) {
    if (depth > MAX_DEPTH) throw new Error('Struktur data terlalu dalam.');
    if (value.length > MAX_ARRAY) throw new Error(`Array "${key}" terlalu besar (maks ${MAX_ARRAY} item).`);
    return value.map(item => sanitizeValue(key, item, depth + 1));
  }

  if (typeof value === 'object') {
    if (depth > MAX_DEPTH) throw new Error('Struktur data terlalu dalam.');
    const keys = Object.keys(value);
    if (keys.length > MAX_KEYS) throw new Error(`Object "${key}" memiliki terlalu banyak field.`);
    const out = {};
    for (const k of keys) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = sanitizeValue(k, value[k], depth + 1);
    }
    return out;
  }

  return undefined;
}

function sanitizeBody(req, res, next) {
  try {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeValue('', req.body, 0);
    }
    next();
  } catch (e) {
    return res.status(400).json({ message: e.message });
  }
}

function antiAbusePayload(req, res, next) {
  const len = Number(req.headers['content-length'] || 0);
  if (len > 15 * 1024 * 1024) return res.status(413).json({ message: 'Payload terlalu besar (maks 15MB).' });
  next();
}

function secureHeaders(req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

module.exports = { sanitizeBody, antiAbusePayload, secureHeaders };
