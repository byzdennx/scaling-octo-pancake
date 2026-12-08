/*
 * ============================================================
 *  MyExam Server — License & Ownership Protection
 *  Copyright (c) 2025 MyExam Owner. All Rights Reserved.
 * ============================================================
 */

const crypto = require('crypto');

const APP_NAME = 'MyExam';
const APP_VERSION = '1.2.0';
const VENDOR = 'Nama Kamu / Instansi Kamu'; // <<< GANTI DENGAN NAMAMU
const COPYRIGHT = `© 2025 ${VENDOR}. All rights reserved. Proprietary software.`;

// Sidik jari kepemilikan — muncul di header & /api/about (bukti autentik)
const BUILD_SIGNATURE = crypto
  .createHash('sha256')
  .update(`${APP_NAME}::${APP_VERSION}::${VENDOR}::proprietary`)
  .digest('hex')
  .slice(0, 16)
  .toUpperCase();

// Tempel PUBLIC KEY hasil `npm run generate-keypair` di sini (atau env LICENSE_PUBLIC_KEY)
const EMBEDDED_PUBLIC_KEY = ``;

function getPublicKey() {
  return process.env.LICENSE_PUBLIC_KEY || EMBEDDED_PUBLIC_KEY;
}

function verifyLicenseSignature(domain, keyB64) {
  const pub = getPublicKey();
  if (!pub) return false;
  try {
    return crypto.verify(
      null,
      Buffer.from(String(domain).toLowerCase().trim()),
      crypto.createPublicKey(pub),
      Buffer.from(String(keyB64), 'base64')
    );
  } catch {
    return false;
  }
}

function verifyLicense() {
  if (process.env.LICENSE_ENFORCE !== 'true') return { ok: true, mode: 'trial' };
  const domain = String(process.env.LICENSE_DOMAIN || '').trim().toLowerCase();
  const key = String(process.env.LICENSE_KEY || '').trim();
  if (!domain || !key) {
    return { ok: false, message: 'LICENSE_ENFORCE=true tetapi LICENSE_DOMAIN / LICENSE_KEY kosong.' };
  }
  if (!getPublicKey()) {
    return { ok: false, message: 'Public key lisensi belum dipasang (LICENSE_PUBLIC_KEY / EMBEDDED_PUBLIC_KEY).' };
  }
  if (!verifyLicenseSignature(domain, key)) {
    return { ok: false, message: `LICENSE_KEY tidak valid untuk domain "${domain}". Instalasi tidak berizin.` };
  }
  return { ok: true, mode: 'licensed', domain };
}

// Menolak request yang datang dari domain di luar lisensi
function domainGuard(req, res, next) {
  if (process.env.LICENSE_ENFORCE !== 'true') return next();
  if (req.path === '/health') return next();
  const allowed = String(process.env.LICENSE_DOMAIN || '').toLowerCase();
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (!host || host === allowed || host.endsWith('.' + allowed) || ['localhost', '127.0.0.1', '::1'].includes(host)) {
    return next();
  }
  return res.status(403).json({
    message: 'Instalasi MyExam ini tidak berlisensi untuk domain ini.',
    code: 'LICENSE_DOMAIN_MISMATCH',
    vendor: VENDOR,
  });
}

// Watermark kepemilikan pada SEMUA respons
function signatureHeader(req, res, next) {
  res.setHeader('X-Powered-By', `${APP_NAME}/${APP_VERSION}`);
  res.setHeader('X-MyExam-Signature', BUILD_SIGNATURE);
  res.setHeader('X-MyExam-License', process.env.LICENSE_ENFORCE === 'true' ? 'licensed' : 'trial');
  next();
}

function aboutInfo() {
  return {
    app: APP_NAME,
    version: APP_VERSION,
    vendor: VENDOR,
    copyright: COPYRIGHT,
    signature: BUILD_SIGNATURE,
    license_mode: process.env.LICENSE_ENFORCE === 'true' ? 'licensed' : 'trial',
    licensed_domain: process.env.LICENSE_ENFORCE === 'true' ? process.env.LICENSE_DOMAIN : null,
  };
}

function printBanner(info) {
  console.log('=======================================================');
  console.log(`  ${APP_NAME} Server v${APP_VERSION}`);
  console.log(`  ${COPYRIGHT}`);
  console.log(`  Signature : ${BUILD_SIGNATURE}`);
  console.log(`  License   : ${info.mode}${info.domain ? ' (' + info.domain + ')' : ''}`);
  console.log('=======================================================');
}

module.exports = { APP_NAME, APP_VERSION, VENDOR, COPYRIGHT, verifyLicense, domainGuard, signatureHeader, aboutInfo, printBanner };
