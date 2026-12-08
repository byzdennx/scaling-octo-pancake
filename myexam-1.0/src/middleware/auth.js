const jwt = require('jsonwebtoken');

const WEAK_SECRETS = new Set([
  '',
  'myexam-secret-ganti-segera',
  'ganti-dengan-secret-panjang-acak',
  'ganti-dengan-output-generate-secret-minimal-32-karakter',
  'secret',
  'changeme',
  'jwt_secret',
]);

function isJwtSecretWeak() {
  const s = process.env.JWT_SECRET || '';
  return WEAK_SECRETS.has(s) || s.length < 32;
}

const SECRET = () => process.env.JWT_SECRET || 'myexam-secret-ganti-segera';
const JWT_OPTS = { issuer: 'myexam-server', algorithm: 'HS256' };

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
  if (!token) return res.status(401).json({ message: 'Token tidak ada. Silakan login.' });
  // Batasi panjang token agar tidak bisa di-inject panjang
  if (token.length > 500) return res.status(401).json({ message: 'Token tidak valid.' });
  
  try {
    const decoded = jwt.verify(token, SECRET(), JWT_OPTS);
    if (decoded.type === 'exam') {
      return res.status(403).json({ message: 'Token ujian tidak berlaku untuk dashboard.' });
    }
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Sesi tidak valid atau kedaluwarsa. Silakan login ulang.' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(403).json({ message: 'Akses ditolak: belum terautentikasi.' });
    return roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Akses ditolak.' });
  };
}

function examAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
  if (!token || token.length > 500) return res.status(401).json({ message: 'Token ujian tidak valid atau tidak ada.' });
  try {
    const decoded = jwt.verify(token, SECRET(), JWT_OPTS);
    if (decoded.type !== 'exam') return res.status(403).json({ message: 'Bukan token ujian.' });
    req.exam = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Sesi ujian berakhir atau tidak valid.' });
  }
}

module.exports = { auth, requireRole, examAuth, SECRET, JWT_OPTS, isJwtSecretWeak };
