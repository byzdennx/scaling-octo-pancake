'use strict';
const { Router } = require('express');
const { body } = require('express-validator');
const c = require('../controllers/authController');
const { loginLimiter } = require('../middleware/rateLimiter');
const { runValidation } = require('../middleware/validator');
const { requireAdmin } = require('../middleware/auth');

const r = Router();
r.post('/login',
  loginLimiter,
  body('username').isString().trim().isLength({ min: 3, max: 60 }),
  body('password').isString().isLength({ min: 6, max: 128 }),
  runValidation,
  c.login);
r.post('/logout', requireAdmin, c.logout);
r.get('/me', requireAdmin, c.me);

module.exports = r;