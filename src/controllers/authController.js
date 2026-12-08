'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { AdminUser, AuditLog } = require('../models');
const { sanitizeText } = require('../utils/sanitizer');

async function login(req, res, next) {
  try {
    const username = sanitizeText(req.body.username, 60);
    const password = req.body.password;
    const user = await AdminUser.findOne({ where: { username } });
    if (!user) return res.status(401).json({ ok: false, error: 'Kredensial salah' });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ ok: false, error: 'Kredensial salah' });

    const token = jwt.sign(
      { sub: user.id, username: user.username, role: user.role },
      env.jwt.secret,
      { expiresIn: env.jwt.expires }
    );

    res.cookie('myexam_central_token', token, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
    });

    await user.update({ last_login_at: new Date() });
    await AuditLog.create({
      actor: user.username, action: 'LOGIN', ip_address: req.ip,
    });

    res.json({
      ok: true,
      data: { token, role: user.role, username: user.username },
    });
  } catch (e) { next(e); }
}

function logout(req, res) {
  res.clearCookie('myexam_central_token');
  res.json({ ok: true });
}

function me(req, res) {
  res.json({ ok: true, data: req.admin });
}

module.exports = { login, logout, me };