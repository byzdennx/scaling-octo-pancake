const { pool } = require('../db');

const GRACE_SECONDS = 15; // Toleransi latensi jaringan saat detik ke-0

function norm(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim().toUpperCase();
}

function isAnswerEqual(given, correct) {
  if (given === null || given === undefined || correct === null || correct === undefined) return false;
  if (Array.isArray(correct)) {
    const arrGiven = Array.isArray(given) ? given : String(given).split(',');
    const a = arrGiven.map(norm).filter(Boolean).sort();
    const b = correct.map(norm).filter(Boolean).sort();
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return norm(given) === norm(correct);
}

// Hitung batas waktu efektif (durasi peserta ATAU jam tutup room, mana yang lebih dulu)
function computeRemainingSeconds(startedAt, durationMinutes, roomEndAt) {
  const startMs = new Date(startedAt).getTime();
  const durationDeadline = startMs + Number(durationMinutes || 60) * 60 * 1000;
  const endDeadline = roomEndAt ? new Date(roomEndAt).getTime() : Infinity;
  const deadline = Math.min(durationDeadline, endDeadline);
  return Math.floor((deadline - Date.now()) / 1000);
}

// Nilai & kunci attempt (dipakai baik oleh /submit manual maupun auto-submit timer habis)
async function finalizeAttempt(attemptId) {
  const aQ = await pool.query('SELECT * FROM attempts WHERE id=$1', [attemptId]);
  if (!aQ.rows.length) return null;
  const attempt = aQ.rows[0];
  if (attempt.submitted_at) return attempt;

  const order = Array.isArray(attempt.question_order) ? attempt.question_order : [];
  const rows = order.length
    ? (await pool.query(
        `SELECT q.id, q.type, q.correct_answer, q.points, a.answer
         FROM questions q
         LEFT JOIN answers a ON a.question_id = q.id AND a.attempt_id = $1
         WHERE q.id = ANY($2)`,
        [attempt.id, order]
      )).rows
    : [];

  let earned = 0;
  for (const row of rows) {
    let isCorrect = null;
    let pts = 0;
    const hasAnswer = row.answer !== null && row.answer !== undefined && row.answer !== '';
    if (row.type !== 'essay' && hasAnswer) {
      isCorrect = isAnswerEqual(row.answer, row.correct_answer);
      pts = isCorrect ? Number(row.points || 0) : 0;
    } else if (row.type !== 'essay' && !hasAnswer) {
      isCorrect = false;
      pts = 0;
    }
    earned += pts;

    await pool.query(
      `INSERT INTO answers(attempt_id, question_id, answer, is_correct, points_earned, updated_at)
       VALUES($1, $2, $3, $4, $5, now())
       ON CONFLICT(attempt_id, question_id)
       DO UPDATE SET is_correct = EXCLUDED.is_correct, points_earned = EXCLUDED.points_earned, updated_at = now()`,
      [attempt.id, row.id, JSON.stringify(row.answer ?? null), isCorrect, pts]
    );
  }

  const max = Number(attempt.max_score) || rows.reduce((s, x) => s + Number(x.points || 0), 0);
  const score = max ? Math.round((earned / max) * 10000) / 100 : 0;
  const finalStatus = rows.some(x => x.type === 'essay') ? 'need_grading' : 'submitted';

  const upd = await pool.query(
    `UPDATE attempts
     SET submitted_at = COALESCE(submitted_at, now()), status = $1, score = $2
     WHERE id = $3 RETURNING *`,
    [finalStatus, score, attempt.id]
  );
  return upd.rows[0];
}

// Sapu bersih semua ujian yang waktunya sudah habis tapi belum klik submit
async function sweepExpiredAttempts(roomId = null) {
  const params = roomId ? [roomId] : [];
  const filter = roomId ? 'AND a.room_id = $1' : '';
  const q = await pool.query(
    `SELECT a.id, a.started_at, rm.duration_minutes, rm.end_at, rm.status AS room_status
     FROM attempts a
     JOIN rooms rm ON rm.id = a.room_id
     WHERE a.submitted_at IS NULL ${filter}`,
    params
  );

  let count = 0;
  for (const row of q.rows) {
    const rem = computeRemainingSeconds(row.started_at, row.duration_minutes, row.end_at);
    if (rem <= -GRACE_SECONDS || row.room_status === 'closed') {
      await finalizeAttempt(row.id);
      count++;
    }
  }
  return count;
}

module.exports = { GRACE_SECONDS, computeRemainingSeconds, finalizeAttempt, sweepExpiredAttempts };
