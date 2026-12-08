const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
r.use(auth);

r.get('/', async (req, res) => {
  const { subject_id = '', type = '', search = '' } = req.query;
  const q = await pool.query(
    `SELECT q.*, s.name subject_name, s.code subject_code FROM questions q
     LEFT JOIN subjects s ON s.id=q.subject_id
     WHERE ($1='' OR q.subject_id::text=$1) AND ($2='' OR q.type=$2)
       AND ($3='' OR q.question_text ILIKE $4)
     ORDER BY q.created_at DESC`,
    [subject_id, type, search, `%${search}%`]
  );
  res.json(q.rows);
});

r.get('/:id', async (req, res) => {
  const q = await pool.query('SELECT * FROM questions WHERE id=$1', [req.params.id]);
  if (!q.rows.length) return res.status(404).json({ message: 'Soal tidak ditemukan.' });
  res.json(q.rows[0]);
});

r.post('/', async (req, res) => {
  try {
    const b = req.body;
    const q = await pool.query(
      `INSERT INTO questions(subject_id,type,question_text,options,correct_answer,explanation,points,difficulty,created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        b.subject_id || null,
        b.type || 'pg',
        b.question_text,
        JSON.stringify(b.options || []),
        JSON.stringify(b.correct_answer ?? null),
        b.explanation || null,
        Number(b.points) || 10,
        b.difficulty || 'sedang',
        req.user.id,
      ]
    );
    res.status(201).json(q.rows[0]);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.put('/:id', async (req, res) => {
  const b = req.body;
  const q = await pool.query(
    `UPDATE questions SET subject_id=$1,type=$2,question_text=$3,options=$4,correct_answer=$5,
     explanation=$6,points=$7,difficulty=$8,updated_at=now() WHERE id=$9 RETURNING *`,
    [
      b.subject_id || null,
      b.type || 'pg',
      b.question_text,
      JSON.stringify(b.options || []),
      JSON.stringify(b.correct_answer ?? null),
      b.explanation || null,
      Number(b.points) || 10,
      b.difficulty || 'sedang',
      req.params.id,
    ]
  );
  res.json(q.rows[0]);
});

// Bulk import dari Excel -> JSON (otomatis cocokkan subject_code seperti "MTK" ke subject_id)
r.post('/bulk/import', async (req, res) => {
  const client = await pool.connect();
  try {
    const items = req.body.questions || req.body;
    const fallbackSubjectId = req.body.default_subject_id || null;
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ message: 'Data soal kosong atau format bukan array.' });
    }

    const subQ = await client.query('SELECT id, UPPER(code) AS code FROM subjects');
    const subjectByCode = Object.fromEntries(subQ.rows.map(s => [s.code, s.id]));

    await client.query('BEGIN');
    let imported = 0;
    let skipped = 0;

    for (const b of items) {
      const text = String(b.question_text ?? '').trim();
      if (!text) {
        skipped++;
        continue;
      }
      const code = String(b.subject_code || '').trim().toUpperCase();
      const subjectId = b.subject_id || subjectByCode[code] || fallbackSubjectId || null;
      const type = ['pg', 'pgk', 'benar_salah', 'essay'].includes(String(b.type || '').toLowerCase())
        ? String(b.type).toLowerCase()
        : 'pg';
      const diff = ['mudah', 'sedang', 'sulit'].includes(String(b.difficulty || '').toLowerCase())
        ? String(b.difficulty).toLowerCase()
        : 'sedang';

      await client.query(
        `INSERT INTO questions(subject_id,type,question_text,options,correct_answer,explanation,points,difficulty,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          subjectId,
          type,
          text,
          JSON.stringify(Array.isArray(b.options) ? b.options : []),
          JSON.stringify(b.correct_answer ?? null),
          b.explanation ? String(b.explanation).trim() : null,
          Number(b.points) || 10,
          diff,
          req.user.id,
        ]
      );
      imported++;
    }

    await client.query('COMMIT');
    res.json({
      message: `${imported} soal berhasil diimpor${skipped ? ` (${skipped} baris kosong dilewati)` : ''}.`,
      imported,
      skipped,
    });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally {
    client.release();
  }
});

r.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM questions WHERE id=$1', [req.params.id]);
  res.json({ message: 'Soal dihapus.' });
});

module.exports = r;
