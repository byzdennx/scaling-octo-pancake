const r = require('express').Router();
const { pool } = require('../db');
const { auth } = require('../middleware/auth');
r.use(auth);

const genCode = () => {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => c[Math.floor(Math.random() * c.length)]).join('');
};
const SELECT = `
  SELECT rm.*, s.name subject_name, s.code subject_code,
    (SELECT COUNT(*)::int FROM room_participants WHERE room_id=rm.id) participant_count,
    (SELECT COUNT(*)::int FROM room_questions WHERE room_id=rm.id) question_count,
    (SELECT COUNT(*)::int FROM attempts WHERE room_id=rm.id) attempt_count,
    (SELECT COUNT(*)::int FROM attempts WHERE room_id=rm.id AND submitted_at IS NOT NULL) submitted_count
  FROM rooms rm LEFT JOIN subjects s ON s.id=rm.subject_id`;

r.get('/', async (req, res) => {
  const q = await pool.query(`${SELECT} ORDER BY rm.created_at DESC`);
  res.json(q.rows);
});
r.post('/', async (req, res) => {
  try {
    const b = req.body;
    const q = await pool.query(
      `INSERT INTO rooms(code,name,subject_id,description,start_at,end_at,duration_minutes,token,status,
       shuffle_questions,shuffle_options,show_result,passing_grade,created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [(b.code || genCode()).toUpperCase(), b.name, b.subject_id || null, b.description || null,
       b.start_at || null, b.end_at || null, b.duration_minutes || 60, b.token || null, b.status || 'draft',
       b.shuffle_questions !== false, b.shuffle_options !== false, !!b.show_result, b.passing_grade || 75, req.user.id]);
    if (Array.isArray(b.question_ids) && b.question_ids.length) {
      for (let i = 0; i < b.question_ids.length; i++)
        await pool.query('INSERT INTO room_questions(room_id,question_id,sort_order) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
          [q.rows[0].id, b.question_ids[i], i]);
    }
    res.status(201).json(q.rows[0]);
  } catch (e) { res.status(400).json({ message: e.message }); }
});
r.get('/:id', async (req, res) => {
  const q = await pool.query(`${SELECT} WHERE rm.id=$1`, [req.params.id]);
  if (!q.rows.length) return res.status(404).json({ message: 'Room tidak ditemukan.' });
  const participants = await pool.query(
    `SELECT p.* FROM participants p JOIN room_participants rp ON rp.participant_id=p.id WHERE rp.room_id=$1 ORDER BY p.name`, [req.params.id]);
  const questions = await pool.query(
    `SELECT q.id,q.question_text,q.type,q.points FROM questions q JOIN room_questions rq ON rq.question_id=q.id WHERE rq.room_id=$1 ORDER BY rq.sort_order`, [req.params.id]);
  res.json({ ...q.rows[0], participants: participants.rows, questions: questions.rows });
});
r.put('/:id', async (req, res) => {
  const b = req.body;
  const q = await pool.query(
    `UPDATE rooms SET name=$1,subject_id=$2,description=$3,start_at=$4,end_at=$5,duration_minutes=$6,token=$7,
     status=$8,shuffle_questions=$9,shuffle_options=$10,show_result=$11,passing_grade=$12,updated_at=now() WHERE id=$13 RETURNING *`,
    [b.name, b.subject_id || null, b.description || null, b.start_at || null, b.end_at || null, b.duration_minutes || 60,
     b.token || null, b.status || 'draft', b.shuffle_questions !== false, b.shuffle_options !== false, !!b.show_result,
     b.passing_grade || 75, req.params.id]);
  res.json(q.rows[0]);
});
r.patch('/:id/status', async (req, res) => {
  const q = await pool.query('UPDATE rooms SET status=$1,updated_at=now() WHERE id=$2 RETURNING *', [req.body.status, req.params.id]);
  res.json(q.rows[0]);
});
r.post('/:id/participants', async (req, res) => {
  const { participant_ids = [], class_name } = req.body;
  let ids = participant_ids;
  if (class_name) {
    const q = await pool.query('SELECT id FROM participants WHERE class_name=$1', [class_name]);
    ids = q.rows.map(x => x.id);
  }
  for (const pid of ids)
    await pool.query('INSERT INTO room_participants(room_id,participant_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.params.id, pid]);
  res.json({ message: `${ids.length} peserta ditambahkan ke room.` });
});
r.post('/:id/questions', async (req, res) => {
  await pool.query('DELETE FROM room_questions WHERE room_id=$1', [req.params.id]);
  const ids = req.body.question_ids || [];
  for (let i = 0; i < ids.length; i++)
    await pool.query('INSERT INTO room_questions(room_id,question_id,sort_order) VALUES($1,$2,$3)', [req.params.id, ids[i], i]);
  res.json({ message: `${ids.length} soal dipasang ke room.` });
});
r.post('/:id/duplicate', async (req, res) => {
  const src = await pool.query('SELECT * FROM rooms WHERE id=$1', [req.params.id]);
  if (!src.rows.length) return res.status(404).json({ message: 'Room tidak ditemukan.' });
  const o = src.rows[0];
  const q = await pool.query(
    `INSERT INTO rooms(code,name,subject_id,description,duration_minutes,token,status,shuffle_questions,shuffle_options,show_result,passing_grade,created_by)
     VALUES($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10,$11) RETURNING *`,
    [genCode(), o.name + ' (Salinan)', o.subject_id, o.description, o.duration_minutes, o.token, o.shuffle_questions, o.shuffle_options, o.show_result, o.passing_grade, req.user.id]);
  await pool.query(`INSERT INTO room_questions(room_id,question_id,sort_order) SELECT $1,question_id,sort_order FROM room_questions WHERE room_id=$2`, [q.rows[0].id, req.params.id]);
  await pool.query(`INSERT INTO room_participants(room_id,participant_id) SELECT $1,participant_id FROM room_participants WHERE room_id=$2`, [q.rows[0].id, req.params.id]);
  res.status(201).json(q.rows[0]);
});
r.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM rooms WHERE id=$1', [req.params.id]);
  res.json({ message: 'Room dihapus.' });
});
module.exports = r;
