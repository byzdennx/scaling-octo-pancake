const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
r.use(auth);

r.get('/', async (req, res) => {
  const { class_name = '', search = '' } = req.query;
  const q = await pool.query(
    `SELECT * FROM participants WHERE ($1='' OR class_name=$1) AND ($2='' OR name ILIKE $3 OR nis ILIKE $3)
     ORDER BY class_name, name`, [class_name, search, `%${search}%`]);
  res.json(q.rows);
});
r.post('/', async (req, res) => {
  try {
    const { nis, name, class_name, gender } = req.body;
    const q = await pool.query('INSERT INTO participants(nis,name,class_name,gender) VALUES($1,$2,$3,$4) RETURNING *',
      [nis, name, class_name || null, gender || null]);
    res.status(201).json(q.rows[0]);
  } catch (e) { res.status(400).json({ message: e.message }); }
});
// Bulk import dari aplikasi / Excel yang sudah diubah ke JSON: [{nis,name,class_name}]
r.post('/bulk', async (req, res) => {
  try {
    const items = req.body.participants || req.body;
    if (!Array.isArray(items)) return res.status(400).json({ message: 'Format harus array.' });
    let inserted = 0;
    for (const p of items) {
      await pool.query(
        `INSERT INTO participants(nis,name,class_name,gender) VALUES($1,$2,$3,$4)
         ON CONFLICT(nis) DO UPDATE SET name=EXCLUDED.name, class_name=EXCLUDED.class_name`,
        [String(p.nis), p.name, p.class_name || null, p.gender || null]);
      inserted++;
    }
    res.json({ message: `${inserted} peserta diproses.` });
  } catch (e) { res.status(400).json({ message: e.message }); }
});
r.put('/:id', async (req, res) => {
  const { nis, name, class_name, gender } = req.body;
  const q = await pool.query('UPDATE participants SET nis=$1,name=$2,class_name=$3,gender=$4 WHERE id=$5 RETURNING *',
    [nis, name, class_name || null, gender || null, req.params.id]);
  res.json(q.rows[0]);
});
r.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM participants WHERE id=$1', [req.params.id]);
  res.json({ message: 'Peserta dihapus.' });
});
module.exports = r;
