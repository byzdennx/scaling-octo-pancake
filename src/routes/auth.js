const r = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { auth, requireRole, SECRET } = require('../middleware/auth');

r.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const q = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
    if (!q.rows.length) return res.status(401).json({ message: 'Email / password salah.' });
    const user = q.rows[0];
    if (!(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ message: 'Email / password salah.' });
    const payload = { id: user.id, name: user.name, email: user.email, role: user.role };
    const token = jwt.sign(payload, SECRET(), { expiresIn: '7d' });
    res.json({ token, user: payload });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

r.get('/me', auth, (req, res) => res.json({ user: req.user }));

r.post('/register', auth, requireRole('admin'), async (req, res) => {
  try {
    const { name, email, password, role = 'teacher' } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const q = await pool.query(
      'INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role',
      [name, email, hash, role]
    );
    res.status(201).json(q.rows[0]);
  } catch (e) { res.status(400).json({ message: e.message }); }
});

r.get('/users', auth, requireRole('admin'), async (req, res) => {
  const q = await pool.query('SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC');
  res.json(q.rows);
});

r.patch('/change-password', auth, async (req, res) => {
  try {
    const { old_password, new_password } = req.body;
    const q = await pool.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
    if (!(await bcrypt.compare(old_password, q.rows[0].password_hash)))
      return res.status(400).json({ message: 'Password lama salah.' });
    await pool.query('UPDATE users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(new_password, 10), req.user.id]);
    res.json({ message: 'Password berhasil diubah.' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = r;
