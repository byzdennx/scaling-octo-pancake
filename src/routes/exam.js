const r = require('express').Router();
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { examAuth, SECRET } = require('../middleware/auth');

const shuffle = a => [...a].sort(() => Math.random() - 0.5);
const equal = (a, b) => {
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  return String(a) === String(b);
};

r.post('/join', async (req, res) => {
  try {
    const { code, nis, token } = req.body;
    const roomQ = await pool.query('SELECT * FROM rooms WHERE code=$1', [String(code).toUpperCase()]);
    if (!roomQ.rows.length) return res.status(404).json({ message: 'Kode room tidak ditemukan.' });
    const room = roomQ.rows[0];
    if (room.status === 'draft') return res.status(403).json({ message: 'Ujian belum dibuka pengawas.' });
    if (room.status === 'closed') return res.status(403).json({ message: 'Ujian sudah ditutup.' });
    if (room.token && room.token !== token) return res.status(403).json({ message: 'Token ujian salah.' });
    const now = new Date();
    if (room.start_at && now < new Date(room.start_at)) return res.status(403).json({ message: 'Ujian belum dimulai.' });
    if (room.end_at && now > new Date(room.end_at)) return res.status(403).json({ message: 'Waktu ujian sudah berakhir.' });

    const pQ = await pool.query('SELECT * FROM participants WHERE nis=$1', [String(nis)]);
    if (!pQ.rows.length) return res.status(404).json({ message: 'NIS tidak terdaftar.' });
    const participant = pQ.rows[0];

    const assigned = await pool.query('SELECT COUNT(*)::int c FROM room_participants WHERE room_id=$1', [room.id]);
    if (assigned.rows[0].c > 0) {
      const ok = await pool.query('SELECT 1 FROM room_participants WHERE room_id=$1 AND participant_id=$2', [room.id, participant.id]);
      if (!ok.rows.length) return res.status(403).json({ message: 'Anda tidak terdaftar di room ini.' });
    }

    const existing = await pool.query('SELECT * FROM attempts WHERE room_id=$1 AND participant_id=$2', [room.id, participant.id]);
    if (existing.rows.length && existing.rows[0].submitted_at)
      return res.status(409).json({ message: 'Anda sudah mengumpulkan ujian ini.' });

    let attempt = existing.rows[0];
    if (!attempt) {
      let qQ = await pool.query(
        `SELECT q.* FROM questions q JOIN room_questions rq ON rq.question_id=q.id WHERE rq.room_id=$1 ORDER BY rq.sort_order`, [room.id]);
      if (!qQ.rows.length)
        qQ = await pool.query('SELECT * FROM questions WHERE subject_id=$1', [room.subject_id]);
      if (!qQ.rows.length) return res.status(400).json({ message: 'Room ini belum memiliki soal.' });
      let questions = qQ.rows;
      if (room.shuffle_questions) questions = shuffle(questions);
      const max = questions.reduce((s, q) => s + Number(q.points || 0), 0);
      const ins = await pool.query(
        'INSERT INTO attempts(room_id,participant_id,question_order,max_score,ip_address,user_agent) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
        [room.id, participant.id, JSON.stringify(questions.map(q => q.id)), max, req.ip, req.headers['user-agent'] || '']);
      attempt = ins.rows[0];
    }

    const examToken = jwt.sign(
      { type: 'exam', attempt_id: attempt.id, room_id: room.id, participant_id: participant.id },
      SECRET(), { expiresIn: `${room.duration_minutes + 30}m` });

    const remaining = Math.max(0, room.duration_minutes * 60 -
      Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000));

    res.json({ token: examToken, attempt_id: attempt.id, remaining_seconds: remaining,
      participant: { id: participant.id, nis: participant.nis, name: participant.name, class_name: participant.class_name },
      room: { id: room.id, code: room.code, name: room.name, duration_minutes: room.duration_minutes, passing_grade: room.passing_grade } });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

r.get('/questions', examAuth, async (req, res) => {
  const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [req.exam.attempt_id]);
  if (!aQ.rows.length || aQ.rows[0].submitted_at) return res.status(400).json({ message: 'Sesi ujian tidak aktif.' });
  const attempt = aQ.rows[0];
  const room = (await pool.query('SELECT * FROM rooms WHERE id=$1', [attempt.room_id])).rows[0];
  const ids = attempt.question_order || [];
  const qQ = await pool.query('SELECT id,type,question_text,options,points FROM questions WHERE id = ANY($1)', [ids]);
  const map = Object.fromEntries(qQ.rows.map(q => [q.id, q]));
  const saved = await pool.query('SELECT question_id,answer FROM answers WHERE attempt_id=$1', [attempt.id]);
  const savedMap = Object.fromEntries(saved.rows.map(a => [a.question_id, a.answer]));
  const questions = ids.map(id => map[id]).filter(Boolean).map(q => ({
    ...q, options: room.shuffle_options && Array.isArray(q.options) ? shuffle(q.options) : q.options,
    saved_answer: savedMap[q.id] ?? null,
  }));
  const remaining = Math.max(0, room.duration_minutes * 60 -
    Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000));
  res.json({ questions, remaining_seconds: remaining, total: questions.length });
});

r.post('/answer', examAuth, async (req, res) => {
  const { question_id, answer } = req.body;
  await pool.query(
    `INSERT INTO answers(attempt_id,question_id,answer,updated_at) VALUES($1,$2,$3,now())
     ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer=EXCLUDED.answer, updated_at=now()`,
    [req.exam.attempt_id, question_id, JSON.stringify(answer)]);
  res.json({ message: 'Jawaban tersimpan.' });
});

r.post('/log', examAuth, async (req, res) => {
  await pool.query('INSERT INTO cheat_logs(attempt_id,event_type,detail) VALUES($1,$2,$3)',
    [req.exam.attempt_id, req.body.event_type || 'unknown', req.body.detail || null]);
  res.json({ message: 'Log tercatat.' });
});

r.post('/submit', examAuth, async (req, res) => {
  try {
    const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [req.exam.attempt_id]);
    if (!aQ.rows.length || aQ.rows[0].submitted_at) return res.status(400).json({ message: 'Sudah dikumpulkan.' });
    const attempt = aQ.rows[0];
    const rows = (await pool.query(
      `SELECT q.id,q.type,q.correct_answer,q.points,a.answer FROM questions q
       LEFT JOIN answers a ON a.question_id=q.id AND a.attempt_id=$1 WHERE q.id = ANY($2)`,
      [attempt.id, attempt.question_order])).rows;
    let earned = 0;
    for (const row of rows) {
      let isCorrect = null, pts = 0;
      if (row.type !== 'essay' && row.answer !== null && row.answer !== undefined) {
        isCorrect = equal(row.answer, row.correct_answer);
        pts = isCorrect ? Number(row.points) : 0;
      }
      earned += pts;
      await pool.query(
        `INSERT INTO answers(attempt_id,question_id,answer,is_correct,points_earned) VALUES($1,$2,$3,$4,$5)
         ON CONFLICT(attempt_id,question_id) DO UPDATE SET is_correct=EXCLUDED.is_correct, points_earned=EXCLUDED.points_earned`,
        [attempt.id, row.id, JSON.stringify(row.answer ?? null), isCorrect, pts]);
    }
    const max = Number(attempt.max_score) || rows.reduce((s, x) => s + Number(x.points), 0);
    const score = max ? Math.round((earned / max) * 10000) / 100 : 0;
    await pool.query('UPDATE attempts SET submitted_at=now(),status=$1,score=$2 WHERE id=$3',
      [rows.some(x => x.type === 'essay') ? 'need_grading' : 'submitted', score, attempt.id]);
    const room = (await pool.query('SELECT show_result,passing_grade FROM rooms WHERE id=$1', [attempt.room_id])).rows[0];
    res.json({ message: 'Ujian berhasil dikumpulkan.', score: room.show_result ? score : null,
      passed: room.show_result ? score >= room.passing_grade : null });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = r;
