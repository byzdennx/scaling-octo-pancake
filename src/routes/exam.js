/*
 * ============================================================
 *  MyExam Server — Exam Routes (Aplikasi Peserta)
 *  Copyright (c) 2025 MyExam Owner. All Rights Reserved.
 *  Proprietary & Confidential — Dilarang menyalin, mengklaim,
 *  atau mendistribusikan ulang tanpa izin tertulis.
 * ============================================================
 */

const r = require('express').Router();
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { examAuth, SECRET, JWT_OPTS } = require('../middleware/auth');
const { GRACE_SECONDS, computeRemainingSeconds, finalizeAttempt } = require('../utils/grader');

// Fisher-Yates shuffle (tidak bias seperti sort(random))
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Respons hasil — score TIDAK pernah bocor jika show_result=false
function buildResultResponse(room, gradedAttempt) {
  const show = room.show_result === true;
  return {
    submitted: true,
    show_result: show,
    message: show
      ? 'Ujian berhasil dikumpulkan.'
      : 'Jawaban berhasil dikumpulkan. Nilai disimpan dan akan diumumkan oleh pengawas.',
    score: show ? Number(gradedAttempt.score) : null,
    passed: show ? Number(gradedAttempt.score) >= Number(room.passing_grade) : null,
  };
}

/* ---------------- JOIN ---------------- */
r.post('/join', async (req, res) => {
  try {
    const { code, nis, token } = req.body;
    const roomQ = await pool.query('SELECT * FROM rooms WHERE code=$1', [String(code || '').trim().toUpperCase()]);
    if (!roomQ.rows.length) return res.status(404).json({ message: 'Kode room tidak ditemukan.' });
    const room = roomQ.rows[0];

    if (room.status === 'draft') return res.status(403).json({ message: 'Ujian belum dibuka pengawas.' });
    if (room.status === 'closed') return res.status(403).json({ message: 'Ujian sudah ditutup.' });
    if (room.token && room.token !== String(token || '').trim()) {
      return res.status(403).json({ message: 'Token ujian salah.' });
    }

    const now = new Date();
    if (room.start_at && now < new Date(room.start_at)) return res.status(403).json({ message: 'Ujian belum dimulai.' });
    if (room.end_at && now > new Date(room.end_at)) return res.status(403).json({ message: 'Waktu ujian sudah berakhir.' });

    const pQ = await pool.query('SELECT * FROM participants WHERE nis=$1', [String(nis || '').trim()]);
    if (!pQ.rows.length) return res.status(404).json({ message: 'NIS tidak terdaftar.' });
    const participant = pQ.rows[0];

    const assigned = await pool.query('SELECT COUNT(*)::int c FROM room_participants WHERE room_id=$1', [room.id]);
    if (assigned.rows[0].c > 0) {
      const ok = await pool.query(
        'SELECT 1 FROM room_participants WHERE room_id=$1 AND participant_id=$2',
        [room.id, participant.id]
      );
      if (!ok.rows.length) return res.status(403).json({ message: 'Anda tidak terdaftar di room ini.' });
    }

    const existing = await pool.query(
      'SELECT * FROM attempts WHERE room_id=$1 AND participant_id=$2',
      [room.id, participant.id]
    );

    if (existing.rows.length) {
      const prev = existing.rows[0];
      if (prev.submitted_at) return res.status(409).json({ message: 'Anda sudah mengumpulkan ujian ini.' });
      // Anti-bypass: jika waktu sebenarnya sudah habis, langsung auto-submit di server
      const remCheck = computeRemainingSeconds(prev.started_at, room.duration_minutes, room.end_at);
      if (remCheck <= 0) {
        await finalizeAttempt(prev.id);
        return res.status(403).json({ message: 'Waktu pengerjaan telah habis. Jawaban otomatis dikumpulkan.' });
      }
    }

    let attempt = existing.rows[0];
    if (!attempt) {
      let qQ = await pool.query(
        `SELECT q.* FROM questions q JOIN room_questions rq ON rq.question_id=q.id
         WHERE rq.room_id=$1 ORDER BY rq.sort_order`,
        [room.id]
      );
      if (!qQ.rows.length && room.subject_id) {
        qQ = await pool.query('SELECT * FROM questions WHERE subject_id=$1', [room.subject_id]);
      }
      if (!qQ.rows.length) return res.status(400).json({ message: 'Room ini belum memiliki soal.' });

      let questions = qQ.rows;
      if (room.shuffle_questions) questions = shuffle(questions);
      const max = questions.reduce((s, q) => s + Number(q.points || 0), 0);

      const ins = await pool.query(
        `INSERT INTO attempts(room_id,participant_id,question_order,max_score,ip_address,user_agent)
         VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
        [room.id, participant.id, JSON.stringify(questions.map(q => q.id)), max, req.ip, String(req.headers['user-agent'] || '').slice(0, 300)]
      );
      attempt = ins.rows[0];
    }

    const remaining = Math.max(0, computeRemainingSeconds(attempt.started_at, room.duration_minutes, room.end_at));
    const examToken = jwt.sign(
      { type: 'exam', attempt_id: attempt.id, room_id: room.id, participant_id: participant.id },
      SECRET(),
      { ...JWT_OPTS, expiresIn: `${Number(room.duration_minutes || 60) + 30}m` }
    );

    res.json({
      token: examToken,
      attempt_id: attempt.id,
      remaining_seconds: remaining,
      server_time: new Date().toISOString(),
      participant: { id: participant.id, nis: participant.nis, name: participant.name, class_name: participant.class_name },
      room: {
        id: room.id,
        code: room.code,
        name: room.name,
        duration_minutes: room.duration_minutes,
        show_result: room.show_result === true,
      },
    });
  } catch (e) {
    res.status(500).json({ message: 'Gagal memulai sesi ujian.' });
  }
});

/* ---------------- STATUS (sinkronisasi timer dari aplikasi) ---------------- */
r.get('/status', examAuth, async (req, res) => {
  const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [req.exam.attempt_id]);
  if (!aQ.rows.length) return res.status(404).json({ message: 'Sesi tidak ditemukan.' });
  const attempt = aQ.rows[0];
  const room = (await pool.query('SELECT * FROM rooms WHERE id=$1', [attempt.room_id])).rows[0];

  if (attempt.submitted_at) {
    return res.json({ remaining_seconds: 0, expired: true, submitted: true, force_submit: false });
  }

  const rawRemaining = computeRemainingSeconds(attempt.started_at, room.duration_minutes, room.end_at);
  if (rawRemaining <= -GRACE_SECONDS || room.status === 'closed') {
    const graded = await finalizeAttempt(attempt.id);
    return res.json({ remaining_seconds: 0, expired: true, auto_submitted: true, ...buildResultResponse(room, graded) });
  }

  res.json({
    remaining_seconds: Math.max(0, rawRemaining),
    expired: rawRemaining <= 0,
    force_submit: rawRemaining <= 0 || room.status === 'closed',
    submitted: false,
    server_time: new Date().toISOString(),
  });
});

/* ---------------- QUESTIONS (tanpa kunci jawaban!) ---------------- */
r.get('/questions', examAuth, async (req, res) => {
  const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [req.exam.attempt_id]);
  if (!aQ.rows.length || aQ.rows[0].submitted_at) {
    return res.status(400).json({ message: 'Sesi ujian sudah berakhir.' });
  }
  const attempt = aQ.rows[0];
  const room = (await pool.query('SELECT * FROM rooms WHERE id=$1', [attempt.room_id])).rows[0];

  const rawRemaining = computeRemainingSeconds(attempt.started_at, room.duration_minutes, room.end_at);
  if (rawRemaining <= 0 || room.status === 'closed') {
    const graded = await finalizeAttempt(attempt.id);
    return res.status(403).json({ expired: true, auto_submitted: true, ...buildResultResponse(room, graded) });
  }

  const ids = attempt.question_order || [];
  // PENTING: correct_answer & explanation TIDAK PERNAH dipilih di sini
  const qQ = await pool.query('SELECT id,type,question_text,options,points FROM questions WHERE id = ANY($1)', [ids]);
  const map = Object.fromEntries(qQ.rows.map(q => [q.id, q]));
  const saved = await pool.query('SELECT question_id,answer FROM answers WHERE attempt_id=$1', [attempt.id]);
  const savedMap = Object.fromEntries(saved.rows.map(a => [a.question_id, a.answer]));

  const questions = ids
    .map(id => map[id])
    .filter(Boolean)
    .map(q => ({
      ...q,
      options: room.shuffle_options && Array.isArray(q.options) ? shuffle(q.options) : q.options,
      saved_answer: savedMap[q.id] ?? null,
    }));

  res.json({
    questions,
    remaining_seconds: Math.max(0, rawRemaining),
    server_time: new Date().toISOString(),
    total: questions.length,
  });
});

/* ---------------- ANSWER (auto-save, divalidasi milik sesi ini) ---------------- */
r.post('/answer', examAuth, async (req, res) => {
  const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [req.exam.attempt_id]);
  if (!aQ.rows.length || aQ.rows[0].submitted_at) {
    return res.status(400).json({ message: 'Ujian sudah dikumpulkan.', expired: true });
  }
  const attempt = aQ.rows[0];
  const room = (await pool.query('SELECT * FROM rooms WHERE id=$1', [attempt.room_id])).rows[0];

  const rawRemaining = computeRemainingSeconds(attempt.started_at, room.duration_minutes, room.end_at);
  if (rawRemaining < -GRACE_SECONDS || room.status === 'closed') {
    const graded = await finalizeAttempt(attempt.id);
    return res.status(403).json({ expired: true, auto_submitted: true, ...buildResultResponse(room, graded) });
  }

  const { question_id, answer } = req.body;
  // Anti-inject jawaban ke soal di luar sesi ini
  const order = Array.isArray(attempt.question_order) ? attempt.question_order : [];
  if (!order.includes(question_id)) {
    return res.status(400).json({ message: 'Soal tidak termasuk dalam sesi ujian ini.' });
  }

  await pool.query(
    `INSERT INTO answers(attempt_id,question_id,answer,updated_at) VALUES($1,$2,$3,now())
     ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer=EXCLUDED.answer, updated_at=now()`,
    [attempt.id, question_id, JSON.stringify(answer ?? null)]
  );

  res.json({
    message: 'Jawaban tersimpan.',
    remaining_seconds: Math.max(0, rawRemaining),
    should_submit_now: rawRemaining <= 0,
  });
});

/* ---------------- LOG anti-cheat (disanitasi) ---------------- */
r.post('/log', examAuth, async (req, res) => {
  // sanitizeBody global sudah membersihkan control-char; di sini hanya dipangkas
  const type = String(req.body.event_type || 'unknown').slice(0, 60);
  const detail = String(req.body.detail || '').slice(0, 500);
  await pool.query('INSERT INTO cheat_logs(attempt_id,event_type,detail) VALUES($1,$2,$3)', [
    req.exam.attempt_id,
    type,
    detail,
  ]);
  res.json({ message: 'Log tercatat.' });
});

/* ---------------- SUBMIT (manual / otomatis saat timer 0) ---------------- */
r.post('/submit', examAuth, async (req, res) => {
  try {
    const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [req.exam.attempt_id]);
    if (!aQ.rows.length) return res.status(404).json({ message: 'Sesi tidak ditemukan.' });
    const room = (await pool.query('SELECT * FROM rooms WHERE id=$1', [aQ.rows[0].room_id])).rows[0];

    const graded = aQ.rows[0].submitted_at ? aQ.rows[0] : await finalizeAttempt(aQ.rows[0].id);
    res.json(buildResultResponse(room, graded));
  } catch (e) {
    res.status(500).json({ message: 'Gagal mengumpulkan ujian.' });
  }
});

module.exports = r;
