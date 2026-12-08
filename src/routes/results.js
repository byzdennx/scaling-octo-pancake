const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
const { sweepExpiredAttempts } = require('../utils/grader');
r.use(auth);

const BASE = `
  SELECT a.id attempt_id, a.score, a.max_score, a.status, a.started_at, a.submitted_at,
    p.id participant_id, p.nis, p.name participant_name, p.class_name,
    rm.id room_id, rm.name room_name, rm.code room_code, rm.passing_grade, rm.show_result,
    s.id subject_id, s.name subject_name, s.code subject_code,
    (SELECT COUNT(*)::int FROM cheat_logs WHERE attempt_id=a.id) violation_count
  FROM attempts a
  JOIN participants p ON p.id=a.participant_id
  JOIN rooms rm ON rm.id=a.room_id
  LEFT JOIN subjects s ON s.id=rm.subject_id`;

r.get('/room/:roomId', async (req, res) => {
  await sweepExpiredAttempts(req.params.roomId);
  const q = await pool.query(`${BASE} WHERE a.room_id=$1 ORDER BY a.score DESC, p.name`, [req.params.roomId]);
  res.json(q.rows);
});

r.get('/room/:roomId/subject', async (req, res) => {
  await sweepExpiredAttempts(req.params.roomId);
  const q = await pool.query(`${BASE} WHERE a.room_id=$1 AND a.submitted_at IS NOT NULL ORDER BY a.score DESC`, [req.params.roomId]);
  const subject = q.rows[0] ? { id: q.rows[0].subject_id, name: q.rows[0].subject_name, code: q.rows[0].subject_code } : null;
  res.json({ subject, total: q.rows.length, results: q.rows });
});

r.get('/student/:participantId', async (req, res) => {
  await sweepExpiredAttempts();
  const q = await pool.query(`${BASE} WHERE a.participant_id=$1 ORDER BY a.started_at DESC`, [req.params.participantId]);
  res.json(q.rows);
});

r.get('/attempt/:attemptId', async (req, res) => {
  const head = await pool.query(`${BASE} WHERE a.id=$1`, [req.params.attemptId]);
  if (!head.rows.length) return res.status(404).json({ message: 'Attempt tidak ditemukan.' });
  const answers = await pool.query(
    `SELECT an.*, q.question_text,q.options,q.correct_answer,q.explanation,q.points max_points,q.type
     FROM answers an JOIN questions q ON q.id=an.question_id WHERE an.attempt_id=$1`,
    [req.params.attemptId]
  );
  res.json({ ...head.rows[0], answers: answers.rows });
});

r.patch('/grade/:answerId', async (req, res) => {
  const pts = Number(req.body.points_earned || 0);
  const q = await pool.query('UPDATE answers SET points_earned=$1,is_correct=$2 WHERE id=$3 RETURNING *', [pts, pts > 0, req.params.answerId]);
  if (!q.rows.length) return res.status(404).json({ message: 'Jawaban tidak ditemukan.' });
  const attemptId = q.rows[0].attempt_id;
  const sum = await pool.query('SELECT COALESCE(SUM(points_earned),0) earned FROM answers WHERE attempt_id=$1', [attemptId]);
  const att = await pool.query('SELECT max_score FROM attempts WHERE id=$1', [attemptId]);
  const score = att.rows[0].max_score ? Math.round((sum.rows[0].earned / att.rows[0].max_score) * 10000) / 100 : 0;
  await pool.query("UPDATE attempts SET score=$1,status='submitted' WHERE id=$2", [score, attemptId]);
  res.json({ message: 'Nilai essay disimpan.', score });
});

r.get('/room/:roomId/export.csv', async (req, res) => {
  await sweepExpiredAttempts(req.params.roomId);
  const q = await pool.query(`${BASE} WHERE a.room_id=$1 ORDER BY a.score DESC`, [req.params.roomId]);
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [
    'Peringkat,NIS,Nama,Kelas,Mapel,Room,Nilai,Status,Lulus,Submit',
    ...q.rows.map((x, i) =>
      [i + 1, x.nis, x.participant_name, x.class_name, x.subject_name, x.room_name, x.score, x.status, Number(x.score) >= x.passing_grade ? 'Ya' : 'Tidak', x.submitted_at || '']
        .map(esc)
        .join(',')
    ),
  ].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="hasil-${req.params.roomId}.csv"`);
  res.send('\uFEFF' + csv);
});

module.exports = r;
