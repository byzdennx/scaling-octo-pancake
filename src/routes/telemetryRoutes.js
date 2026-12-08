'use strict';
const { Router } = require('express');
const { body } = require('express-validator');
const c = require('../controllers/telemetryController');
const { requireAdmin, requireTelemetryToken } = require('../middleware/auth');
const { runValidation } = require('../middleware/validator');

const r = Router();
r.post('/ping',
  requireTelemetryToken,
  body('instance_id').isString().isLength({ min: 4, max: 100 }),
  runValidation,
  c.ping);
r.get('/', requireAdmin, c.listInstances);

module.exports = r;