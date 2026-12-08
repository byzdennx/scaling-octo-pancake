const r = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { auth, requireRole, SECRET, JWT_OPTS, isJwtSecretWeak } = require('../middleware/auth');

r.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const q = await pool.query('SELECT * FROM users WHERE LOWER(email)=$1', [email]);
    if (!q.rows.length) return res.status(401).json({ message: 'Email atau password salah.' });
    const user = q.rows[0];
    if (!(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: 'Email atau password salah.' });
    }
    const payload = { id: user.id, name: user.name, email: user.email, role: user.role };
    const token = jwt.sign(payload, SECRET(), { ...JWT_OPTS, expiresIn: '12h' });
    res.json({ token, user: payload });
  } catch (e) {
    res.status(500).json({ message: 'Gagal memproses login.' });
  }
});

r.get('/me', auth, (req, res) => res.json({ user: req.user }));

// Cek apakah server masih memakai JWT_SECRET lemah atau password default admin123
r.get('/security-status', auth, async (req, res) => {
  try {
    const uQ = await pool.query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
    const defaultPasswordActive = uQ.rows.length
      ? await bcrypt.compare('admin123', uQ.rows[0].password_hash)
      : false;
    const exposedRoomsQ = await pool.query('SELECT COUNT(*)::int c FROM rooms WHERE show_result = true');
    res.json({
      jwt_weak: isJwtSecretWeak(),
      default_password_active: defaultPasswordActive,
      strict_mode: process.env.STRICT_SECURITY === 'true',
      rooms_showing_result: exposedRoomsQ.rows[0].c,
    });
  } catch {
    res.status(500).json({ message: 'Gagal memeriksa status keamanan.' });
  }
});

r.post('/register', auth, requireRole('admin'), async (req, res) => {
  try {
    const { name, email, password, role = 'teacher' } = req.body;
    if (!password || String(password).length < 8) {
      return res.status(400).json({ message: 'Password minimal 8 karakter.' });
    }
    const hash = await bcrypt.hash(password, 10);
    const q = await pool.query(
      'INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role',
      [name, String(email).trim().toLowerCase(), hash, role === 'admin' ? 'admin' : 'teacher']
    );
    res.status(201).json(q.rows[0]);
  } catch (e) {
    res.status(400).json({ message: 'Email sudah terdaftar atau data tidak valid.' });
  }
});

r.get('/users', auth, requireRole('admin'), async (req, res) => {
  const q = await pool.query('SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC');
  res.json(q.rows);
});

r.delete('/users/:id', auth, requireRole('admin'), async (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ message: 'Tidak dapat menghapus akun sendiri.' });
  }
  await pool.query('DELETE FROM users WHERE id=$1', [req.params.id]);
  res.json({ message: 'Akun pengguna dihapus.' });
});

r.patch('/change-password', auth, async (req, res) => {
  try {
    const { old_password, new_password } = req.body;
    if (!new_password || String(new_password).length < 8) {
      return res.status(400).json({ message: 'Password baru minimal 8 karakter.' });
    }
    if (new_password === 'admin123') {
      return res.status(400).json({ message: 'Jangan gunakan password default admin123.' });
    }
    const q = await pool.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
    if (!(await bcrypt.compare(String(old_password || ''), q.rows[0].password_hash))) {
      return res.status(400).json({ message: 'Password lama salah.' });
    }
    await pool.query('UPDATE users SET password_hash=$1 WHERE id=$2', [
      await bcrypt.hash(new_password, 10),
      req.user.id,
    ]);
    res.json({ message: 'Password berhasil diperbarui.' });
  } catch {
    res.status(500).json({ message: 'Gagal mengubah password.' });
  }
});

module.exports = r;
