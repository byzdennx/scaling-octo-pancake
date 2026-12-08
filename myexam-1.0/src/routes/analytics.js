const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
const { sweepExpiredAttempts } = require('../utils/grader');
r.use(auth);

r.get('/overview', async (req, res) => {
  await sweepExpiredAttempts();
  const one = async sql => (await pool.query(sql)).rows[0].c;
  res.json({
    total_rooms: await one('SELECT COUNT(*)::int c FROM rooms'),
    active_rooms: await one("SELECT COUNT(*)::int c FROM rooms WHERE status='active'"),
    total_participants: await one('SELECT COUNT(*)::int c FROM participants'),
    total_questions: await one('SELECT COUNT(*)::int c FROM questions'),
    total_subjects: await one('SELECT COUNT(*)::int c FROM subjects'),
    total_submitted: await one('SELECT COUNT(*)::int c FROM attempts WHERE submitted_at IS NOT NULL'),
    in_progress: await one("SELECT COUNT(*)::int c FROM attempts WHERE submitted_at IS NULL"),
    avg_score: Number(
      (await pool.query("SELECT COALESCE(ROUND(AVG(score),2),0) c FROM attempts WHERE submitted_at IS NOT NULL")).rows[0].c
    ),
  });
});

r.get('/room/:roomId', async (req, res) => {
  await sweepExpiredAttempts(req.params.roomId);
  const attempts = (
    await pool.query('SELECT score FROM attempts WHERE room_id=$1 AND submitted_at IS NOT NULL ORDER BY score', [req.params.roomId])
  ).rows;
  const room = (
    await pool.query(
      `SELECT rm.*, s.name subject_name,
         (SELECT COUNT(*)::int FROM room_participants WHERE room_id=rm.id) registered,
         (SELECT COUNT(*)::int FROM attempts WHERE room_id=rm.id) started
       FROM rooms rm LEFT JOIN subjects s ON s.id=rm.subject_id WHERE rm.id=$1`,
      [req.params.roomId]
    )
  ).rows[0];
  if (!room) return res.status(404).json({ message: 'Room tidak ditemukan.' });

  const scores = attempts.map(a => Number(a.score));
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const median = scores.length ? scores[Math.floor(scores.length / 2)] : 0;
  const buckets = [
    { label: '0–40', count: scores.filter(s => s <= 40).length },
    { label: '41–60', count: scores.filter(s => s > 40 && s <= 60).length },
    { label: '61–75', count: scores.filter(s => s > 60 && s <= 75).length },
    { label: '76–90', count: scores.filter(s => s > 75 && s <= 90).length },
    { label: '91–100', count: scores.filter(s => s > 90).length },
  ];

  const perQuestion = (
    await pool.query(
      `SELECT q.id, LEFT(q.question_text, 80) question_text, q.type, q.difficulty,
         COUNT(an.id)::int answered,
         COUNT(CASE WHEN an.is_correct THEN 1 END)::int correct,
         CASE WHEN COUNT(an.id)=0 THEN 0 ELSE ROUND(COUNT(CASE WHEN an.is_correct THEN 1 END)::numeric / COUNT(an.id) * 100, 1) END correct_percent
       FROM questions q
       JOIN room_questions rq ON rq.question_id=q.id
       LEFT JOIN answers an ON an.question_id=q.id
       LEFT JOIN attempts a ON a.id=an.attempt_id AND a.submitted_at IS NOT NULL
       WHERE rq.room_id=$1 GROUP BY q.id ORDER BY correct_percent ASC`,
      [req.params.roomId]
    )
  ).rows;

  res.json({
    room,
    total_submitted: scores.length,
    completion_rate: room.registered ? Math.round((room.started / room.registered) * 100) : 0,
    average: Math.round(avg * 100) / 100,
    median,
    highest: scores.length ? Math.max(...scores) : 0,
    lowest: scores.length ? Math.min(...scores) : 0,
    pass_rate: scores.length ? Math.round((scores.filter(s => s >= room.passing_grade).length / scores.length) * 100) : 0,
    distribution: buckets,
    per_question: perQuestion,
  });
});

module.exports = r;
