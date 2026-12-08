'use strict';
const crypto = require('crypto');

// Hilangkan 0/O, 1/I/L agar tidak ambigu saat diketik di aplikasi Android
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomBlock(len = 4) {
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Generate format: SCH-XXXX-XXXX */
function generateAccessCode() {
  return `SCH-${randomBlock()}-${randomBlock()}`;
}

/** Normalisasi input user: huruf besar, buang spasi/karakter ilegal */
function normalizeAccessCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
}

module.exports = { generateAccessCode, normalizeAccessCode, ALPHABET };