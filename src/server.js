const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
require('dotenv').config();

const { initDB } = require('./db');
const { isJwtSecretWeak } = require('./middleware/auth');
const { sweepExpiredAttempts } = require('./utils/grader');

// Blokir startup di mode ketat jika JWT_SECRET belum diganti
if (isJwtSecretWeak()) {
  const msg = '[SECURITY WARNING] JWT_SECRET belum disetel atau kurang dari 32 karakter! Jalankan `npm run generate-secret`.';
  if (process.env.STRICT_SECURITY === 'true') {
    console.error(msg + ' Server dihentikan karena STRICT_SECURITY=true.');
    process.exit(1);
  } else {
    console.warn(msg);
  }
}

const app = express();
const PORT = process.env.PORT || 8080;

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(morgan('short'));

// Rate limit login dashboard: 15 percobaan / 15 menit per IP
app.use(
  '/api/auth/login',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: { message: 'Terlalu banyak percobaan login. Coba lagi 15 menit lagi.' },
  })
);

// Rate limit join ujian berbasis IP + NIS (aman untuk lab sekolah 1 Wi-Fi bersama)
app.use(
  '/api/exam/join',
  rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 12,
    validate: false,
    keyGenerator: req => `${req.ip}:${String(req.body?.nis || 'anon').trim()}`,
    message: { message: 'Terlalu banyak percobaan masuk ujian untuk NIS ini. Tunggu beberapa menit.' },
  })
);

app.get('/health', (req, res) => res.json({ status: 'ok', app: 'MyExam Server', time: new Date().toISOString() }));
app.get('/api', (req, res) =>
  res.json({
    app: 'MyExam API',
    version: '1.1.0',
    docs: ['/api/auth', '/api/subjects', '/api/participants', '/api/questions', '/api/rooms', '/api/exam', '/api/results', '/api/analytics'],
  })
);

app.use('/api/auth', require('./routes/auth'));
app.use('/api/subjects', require('./routes/subjects'));
app.use('/api/participants', require('./routes/participants'));
app.use('/api/questions', require('./routes/questions'));
app.use('/api/rooms', require('./routes/rooms'));
app.use('/api/exam', require('./routes/exam'));
app.use('/api/results', require('./routes/results'));
app.use('/api/analytics', require('./routes/analytics'));

app.use(express.static(path.join(__dirname, '../public')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
});

initDB()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`[MyExam] Berjalan di port ${PORT}`));
    // Background worker: cek & auto-submit ujian yang waktunya habis setiap 30 detik
    setInterval(() => {
      sweepExpiredAttempts().catch(err => console.error('[Sweeper]', err.message));
    }, 30 * 1000);
  })
  .catch(e => {
    console.error('Gagal konek database:', e.message);
    process.exit(1);
  });
