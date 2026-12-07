const jwt = require('jsonwebtoken');
const SECRET = () => process.env.JWT_SECRET || 'myexam-secret-ganti-segera';

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ message: 'Token tidak ada. Silakan login.' });
  try {
    const decoded = jwt.verify(token, SECRET());
    if (decoded.type === 'exam') return res.status(403).json({ message: 'Token ujian tidak berlaku untuk dashboard.' });
    req.user = decoded;
    next();
  } catch { return res.status(401).json({ message: 'Token tidak valid / kedaluwarsa.' }); }
}

function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Akses ditolak.' });
}

function examAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ message: 'Token ujian tidak ada.' });
  try {
    const decoded = jwt.verify(token, SECRET());
    if (decoded.type !== 'exam') return res.status(403).json({ message: 'Bukan token ujian.' });
    req.exam = decoded;
    next();
  } catch { return res.status(401).json({ message: 'Sesi ujian tidak valid.' }); }
}

module.exports = { auth, requireRole, examAuth, SECRET };
