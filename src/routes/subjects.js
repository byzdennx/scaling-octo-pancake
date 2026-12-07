const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
r.use(auth);

r.get('/', async (req, res) => {
  const q = await pool.query(`
    SELECT s.*, (SELECT COUNT(*)::int FROM questions WHERE subject_id=s.id) question_count
    FROM subjects s ORDER BY s.name`);
  res.json(q.rows);
});
r.post('/', async (req, res) => {
  try {
    const { code, name, description } = req.body;
    const q = await pool.query('INSERT INTO subjects(code,name,description) VALUES($1,$2,$3) RETURNING *',
      [code.toUpperCase(), name, description || null]);
    res.status(201).json(q.rows[0]);
  } catch (e) { res.status(400).json({ message: e.message }); }
});
r.put('/:id', async (req, res) => {
  const { code, name, description } = req.body;
  const q = await pool.query('UPDATE subjects SET code=$1,name=$2,description=$3 WHERE id=$4 RETURNING *',
    [code.toUpperCase(), name, description || null, req.params.id]);
  res.json(q.rows[0]);
});
r.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM subjects WHERE id=$1', [req.params.id]);
  res.json({ message: 'Mapel dihapus.' });
});
module.exports = r;
