const r = require('express').Router();
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { examAuth, SECRET, JWT_OPTS } = require('../middleware/auth');
const { sanitizeString } = require('../middleware/security');
const { GRACE_SECONDS, computeRemainingSeconds, finalizeAttempt } = require('../utils/grader');

// ... (bagian shuffle dan helper tetap sama, hanya tambahkan sanitasi pada log)
r.post('/log', examAuth, async (req, res) => {
  const type = sanitizeString(String(req.body.event_type || 'unknown')).slice(0, 60);
  const detail = sanitizeString(String(req.body.detail || '')).slice(0, 500);
  await pool.query('INSERT INTO cheat_logs(attempt_id,event_type,detail) VALUES($1,$2,$3)', [
    req.exam.attempt_id, type, detail,
  ]);
  res.json({ message: 'Log tercatat.' });
});
