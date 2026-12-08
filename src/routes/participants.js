const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
r.use(auth);

r.get('/', async (req, res) => {
  const { class_name = '', search = '' } = req.query;
  const q = await pool.query(
    `SELECT * FROM participants WHERE ($1='' OR class_name=$1) AND ($2='' OR name ILIKE $3 OR nis ILIKE $3)
     ORDER BY class_name, name`,
    [class_name, search, `%${search}%`]
  );
  res.json(q.rows);
});

r.post('/', async (req, res) => {
  try {
    const { nis, name, class_name, gender } = req.body;
    const q = await pool.query(
      'INSERT INTO participants(nis,name,class_name,gender) VALUES($1,$2,$3,$4) RETURNING *',
      [String(nis).trim(), String(name).trim(), class_name || null, gender || null]
    );
    res.status(201).json(q.rows[0]);
  } catch (e) {
    res.status(400).json({ message: 'NIS sudah terdaftar atau data tidak lengkap.' });
  }
});

// Bulk import dari hasil konversi Excel -> JSON di frontend
r.post('/bulk', async (req, res) => {
  const client = await pool.connect();
  try {
    const items = req.body.participants || req.body;
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ message: 'Data peserta kosong atau format bukan array.' });
    }
    await client.query('BEGIN');
    let processed = 0;
    let skipped = 0;
    for (const p of items) {
      const nis = String(p.nis ?? '').trim();
      const name = String(p.name ?? '').trim();
      if (!nis || !name) {
        skipped++;
        continue;
      }
      await client.query(
        `INSERT INTO participants(nis, name, class_name, gender)
         VALUES($1, $2, $3, $4)
         ON CONFLICT(nis) DO UPDATE
         SET name = EXCLUDED.name,
             class_name = COALESCE(EXCLUDED.class_name, participants.class_name),
             gender = COALESCE(EXCLUDED.gender, participants.gender)`,
        [nis, name, p.class_name ? String(p.class_name).trim() : null, p.gender ? String(p.gender).trim() : null]
      );
      processed++;
    }
    await client.query('COMMIT');
    res.json({ message: `${processed} peserta berhasil diimpor${skipped ? ` (${skipped} baris kosong dilewati)` : ''}.`, processed, skipped });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally {
    client.release();
  }
});

r.put('/:id', async (req, res) => {
  const { nis, name, class_name, gender } = req.body;
  const q = await pool.query(
    'UPDATE participants SET nis=$1,name=$2,class_name=$3,gender=$4 WHERE id=$5 RETURNING *',
    [String(nis).trim(), String(name).trim(), class_name || null, gender || null, req.params.id]
  );
  res.json(q.rows[0]);
});

r.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM participants WHERE id=$1', [req.params.id]);
  res.json({ message: 'Peserta dihapus.' });
});

module.exports = r;
