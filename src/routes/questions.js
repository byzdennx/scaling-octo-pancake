const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
r.use(auth);

r.get('/', async (req, res) => {
  const { subject_id = '', type = '', search = '' } = req.query;
  const q = await pool.query(`
    SELECT q.*, s.name subject_name, s.code subject_code FROM questions q
    LEFT JOIN subjects s ON s.id=q.subject_id
    WHERE ($1='' OR q.subject_id::text=$1) AND ($2='' OR q.type=$2)
      AND ($3='' OR q.question_text ILIKE $4)
    ORDER BY q.created_at DESC`, [subject_id, type, search, `%${search}%`]);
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
      [b.subject_id || null, b.type || 'pg', b.question_text, JSON.stringify(b.options || []),
       JSON.stringify(b.correct_answer ?? null), b.explanation || null, b.points || 10, b.difficulty || 'sedang', req.user.id]);
    res.status(201).json(q.rows[0]);
  } catch (e) { res.status(400).json({ message: e.message }); }
});
r.put('/:id', async (req, res) => {
  const b = req.body;
  const q = await pool.query(
    `UPDATE questions SET subject_id=$1,type=$2,question_text=$3,options=$4,correct_answer=$5,
     explanation=$6,points=$7,difficulty=$8,updated_at=now() WHERE id=$9 RETURNING *`,
    [b.subject_id || null, b.type || 'pg', b.question_text, JSON.stringify(b.options || []),
     JSON.stringify(b.correct_answer ?? null), b.explanation || null, b.points || 10, b.difficulty || 'sedang', req.params.id]);
  res.json(q.rows[0]);
});
r.post('/bulk/import', async (req, res) => {
  try {
    const items = req.body.questions || req.body;
    let n = 0;
    for (const b of items) {
      await pool.query(
        `INSERT INTO questions(subject_id,type,question_text,options,correct_answer,explanation,points,difficulty,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [b.subject_id || null, b.type || 'pg', b.question_text, JSON.stringify(b.options || []),
         JSON.stringify(b.correct_answer ?? null), b.explanation || null, b.points || 10, b.difficulty || 'sedang', req.user.id]);
      n++;
    }
    res.json({ message: `${n} soal diimpor.` });
  } catch (e) { res.status(400).json({ message: e.message }); }
});
r.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM questions WHERE id=$1', [req.params.id]);
  res.json({ message: 'Soal dihapus.' });
});
module.exports = r;
