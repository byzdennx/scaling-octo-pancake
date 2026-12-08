const { pool } = require('../db');

// Pola berbahaya yang akan diblokir
const DANGEROUS_PATTERNS = [
  // SQL Injection
  /(\%27)|(\'|(\-\-)|(\%23)|(#))/gi,
  /\w*((\%27)|(\'))((\%6F)|o|(\%4F))((\%72)|r|(\%52))/gi,
  /((\%27)|(\'))union/gi,
  /exec(\s|\+)+(s*?)(p|w)/gi,
  /UNION(\s+)?SELECT/gi,
  /INSERT(\s+)?INTO/gi,
  /DELETE(\s+)?FROM/gi,
  /DROP(\s+)?TABLE/gi,
  /(\%3B|;)/gi,
  // Script Injection / XSS
  /<script[^>]*>[\s\S]*?<\/script>/gi,
  /javascript:/gi,
  /on\w+\s*=/gi, // onload, onclick, onerror
  /<iframe/gi,
  /<object/gi,
  /eval\s*\(/gi,
];

const MAX_LENGTHS = {
  code: 30, name: 150, email: 160, password: 128,
  nis: 40, token: 30, explanation: 2000, detail: 500,
};

function sanitizeString(str) {
  if (typeof str !== 'string') return str;
  let result = str.trim();
  // Hapus karakter kontrol berbahaya
  result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  // Cek pola berbahaya
  for (const p of DANGEROUS_PATTERNS) {
    if (p.test(result)) {
      throw new Error('Input mengandung pola tidak diizinkan. Harap masukkan data yang valid.');
    }
  }
  // Batasi panjang
  return result;
}

function checkLength(obj, field, max) {
  if (typeof obj[field] === 'string' && obj[field].length > max) {
    throw new Error(`Field ${field} melebihi batas maksimal (${max} karakter).`);
  }
}

function sanitizeBody(req, res, next) {
  try {
    const body = req.body || {};
    const query = req.query || {};
    const params = req.params || {};
    const sanitizeObj = (o) => {
      for (const k of Object.keys(o)) {
        if (typeof o[k] === 'string') o[k] = sanitizeString(o[k]);
      }
    };
    sanitizeObj(body);
    sanitizeObj(query);
    sanitizeObj(params);
    // Validasi panjang khusus
    for (const [k, maxLen] of Object.entries(MAX_LENGTHS)) {
      if (body[k] !== undefined) checkLength(body, k, maxLen);
      if (query[k] !== undefined) checkLength(query, k, maxLen);
    }
    next();
  } catch (e) {
    return res.status(400).json({ message: e.message });
  }
}

function antiRegexDenial(req, res, next) {
  try {
    const rawBody = JSON.stringify(req.body || '');
    // Deteksi regex denial of service (ReDoS): nested quantifier atau panjang berlebihan
    if (rawBody.length > 15000) {
      return res.status(413).json({ message: 'Payload terlalu besar.' });
    }
    // Blokir jika ada karakter berulang ekstrem dalam body
    const excessiveRepeat = /(.)\1{50,}/g;
    if (excessiveRepeat.test(rawBody)) {
      return res.status(400).json({ message: 'Karakter berulang ekstrem tidak diizinkan.' });
    }
    next();
  } catch {
    next();
  }
}

function secureHeaders(req, res, next) {
  // Mencegah caching data sensitif
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  // Mencegah clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  // Mencegah MIME sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // HSTS (hanya produksi HTTPS)
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

module.exports = { sanitizeBody, antiRegexDenial, secureHeaders, sanitizeString, MAX_LENGTHS };
