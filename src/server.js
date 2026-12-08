/*
 * ============================================================
 *  MyExam Server — Main Entrypoint
 *  Copyright (c) 2025 MyExam Owner. All Rights Reserved.
 *  Proprietary & Confidential — Dilarang menyalin, mengklaim,
 *  atau mendistribusikan ulang tanpa izin tertulis.
 * ============================================================
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const { initDB, pool } = require('./db');
const { isJwtSecretWeak } = require('./middleware/auth');
const { sweepExpiredAttempts } = require('./utils/grader');
const { sanitizeBody, antiAbusePayload, secureHeaders } = require('./middleware/security');
const {
  verifyLicense,
  printBanner,
  signatureHeader,
  domainGuard,
  aboutInfo,
  APP_VERSION,
} = require('./utils/license');

/* ---------- 1. Validasi keamanan startup ---------- */
if (isJwtSecretWeak()) {
  const msg = '[SECURITY] JWT_SECRET belum disetel / kurang dari 32 karakter. Jalankan: npm run generate-secret';
  if (process.env.STRICT_SECURITY === 'true') {
    console.error(msg + ' — server dihentikan (STRICT_SECURITY=true).');
    process.exit(1);
  }
  console.warn(msg);
}

const app = express();
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

/* ---------- 2. Trust proxy (Railway / Nginx / Cloudflare) ---------- */
const tpRaw = process.env.TRUST_PROXY ?? '1';
app.set('trust proxy', tpRaw === 'true' ? true : tpRaw === 'false' ? false : isNaN(Number(tpRaw)) ? tpRaw : Number(tpRaw));

/* ---------- 3. Headers keamanan + CSP ---------- */
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(secureHeaders);
app.use(signatureHeader); // watermark kepemilikan di setiap respons

/* ---------- 4. CORS terkonfigurasi ---------- */
const corsOrigins = String(process.env.CORS_ORIGINS || '*').split(',').map(s => s.trim());
app.use(cors({ origin: corsOrigins.includes('*') ? true : corsOrigins }));

/* ---------- 5. Body parser + logging ---------- */
app.use(express.json({ limit: '15mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
  skip: req => req.url === '/health',
}));

/* ---------- 6. Rate limiting (aman untuk lab sekolah 1 IP) ---------- */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  validate: false,
  message: { message: 'Terlalu banyak percobaan login. Coba lagi 15 menit lagi.' },
});
const joinLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 12,
  validate: false,
  keyGenerator: req => `${req.ip}:${String(req.body?.nis || 'anon').trim()}`,
  message: { message: 'Terlalu banyak percobaan masuk ujian untuk NIS ini.' },
});
// Traffic ujian dibatasi per TOKEN sesi (bukan IP) agar 1 Wi-Fi sekolah tidak kena blokir
const examLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 1200,
  validate: false,
  keyGenerator: req => String(req.headers.authorization || req.ip).slice(0, 120),
  message: { message: 'Terlalu banyak permintaan dari sesi ini.' },
});
const dashboardLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 600,
  validate: false,
  message: { message: 'Terlalu banyak permintaan. Silakan tunggu.' },
});

app.use('/api/auth/login', loginLimiter);
app.use('/api/exam/join', joinLimiter);
app.use('/api/exam', examLimiter);
app.use('/api', dashboardLimiter);

/* ---------- 7. Sanitasi + lisensi domain ---------- */
app.use('/api', sanitizeBody, antiAbusePayload);

/* ---------- 8. Health & About ---------- */
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', app: 'MyExam Server', version: APP_VERSION, time: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'db_error' });
  }
});
app.get('/api/about', (req, res) => res.json(aboutInfo()));
app.get('/api', (req, res) =>
  res.json({ app: 'MyExam API', version: APP_VERSION, ...aboutInfo() })
);

// Domain guard setelah health (agar load balancer tetap bisa cek)
app.use(domainGuard);

/* ---------- 9. Routes ---------- */
app.use('/api/auth', require('./routes/auth'));
app.use('/api/subjects', require('./routes/subjects'));
app.use('/api/participants', require('./routes/participants'));
app.use('/api/questions', require('./routes/questions'));
app.use('/api/rooms', require('./routes/rooms'));
app.use('/api/exam', require('./routes/exam'));
app.use('/api/results', require('./routes/results'));
app.use('/api/analytics', require('./routes/analytics'));

/* ---------- 10. Dashboard static + SPA fallback ---------- */
app.use(express.static(path.join(__dirname, '../public')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

/* ---------- 11. 404 API + error handler ---------- */
app.use('/api', (req, res) => res.status(404).json({ message: 'Endpoint tidak ditemukan.' }));
app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large') return res.status(413).json({ message: 'Payload terlalu besar.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ message: 'Body JSON tidak valid.' });
  console.error('[ERROR]', err.message);
  res.status(500).json({ message: 'Internal server error' });
});

/* ---------- 12. Startup + Sweeper + Graceful shutdown ---------- */
let server;
let sweeperTimer;

async function start() {
  await initDB();

  const license = verifyLicense();
  printBanner(license);
  if (!license.ok) {
    console.error('[LICENSE]', license.message);
    process.exit(1);
  }

  server = app.listen(PORT, HOST, () => console.log(`[MyExam] v${APP_VERSION} berjalan di http://${HOST}:${PORT}`));

  // Auto-submit ujian yang habis waktu — pertama saat boot, lalu tiap 30 detik
  sweepExpiredAttempts().catch(() => {});
  sweeperTimer = setInterval(() => {
    sweepExpiredAttempts().catch(err => console.error('[Sweeper]', err.message));
  }, 30 * 1000);
  sweeperTimer.unref();
}

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[MyExam] ${signal} diterima, mematikan dengan aman...`);
  clearInterval(sweeperTimer);
  if (server) {
    server.close(async () => {
      try { await pool.end(); } catch {}
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch(e => {
  console.error('Gagal menjalankan server:', e.message);
  process.exit(1);
});
