'use strict';
const { Router } = require('express');
const c = require('../controllers/dashboardController');
const { requireAdmin } = require('../middleware/auth');

const r = Router();
r.get('/health', c.health);
r.get('/stats', requireAdmin, c.stats);
r.get('/audit-logs', requireAdmin, c.auditLogs);
module.exports = r;