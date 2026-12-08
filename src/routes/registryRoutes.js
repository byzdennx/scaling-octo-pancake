'use strict';
const { Router } = require('express');
const { body, param } = require('express-validator');
const c = require('../controllers/registryController');
const { registerLimiter, verifyLimiter } = require('../middleware/rateLimiter');
const { runValidation, sanitizeRegistryInput } = require('../middleware/validator');
const { requireAdmin, requireRole } = require('../middleware/auth');

const r = Router();

// PUBLIK — pengajuan whitelist
r.post('/register',
  registerLimiter,
  sanitizeRegistryInput,
  body('school_name').isString().isLength({ min: 3, max: 150 }),
  body('domain').isString().isLength({ min: 4, max: 253 }),
  body('contact_email').optional({ nullable: true }).isEmail().isLength({ max: 150 }),
  runValidation,
  c.registerSchool);

// PUBLIK — verifikasi untuk aplikasi Android
r.get('/verify/:code', verifyLimiter, param('code').isLength({ min: 4, max: 20 }), runValidation, c.verifyByAccessCode);

// ADMIN
r.get('/', requireAdmin, c.listSchools);
r.get('/:id', requireAdmin, c.getSchool);
r.patch('/:id/status', requireAdmin, requireRole('superadmin'), body('status').isString(), runValidation, c.setStatus);
r.patch('/:id', requireAdmin, sanitizeRegistryInput, c.updateSchool);
r.delete('/:id', requireAdmin, requireRole('superadmin'), c.deleteSchool);

module.exports = r;