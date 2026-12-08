'use strict';
const xss = require('xss');

/** Sanitasi HTML ringan untuk string masuk (cek ReDoS-safe: tidak pakai regex kompleks) */
function sanitizeText(input, maxLen = 200) {
  if (typeof input !== 'string') return '';
  const clipped = input.slice(0, maxLen);
  return xss(clipped, {
    whiteList: {},          // tidak ada tag diizinkan
    stripIgnoreTag: true,
    stripIgnoreTagBody: ['script', 'style'],
  }).trim();
}

/** Validasi domain/host: tidak boleh mengandung protokol, path, atau karakter aneh */
function isValidHost(host) {
  if (typeof host !== 'string') return false;
  if (host.length < 4 || host.length > 253) return false;
  // regex linear-time (aman dari ReDoS)
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(host);
}

module.exports = { sanitizeText, isValidHost };