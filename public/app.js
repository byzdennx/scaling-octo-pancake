let subjects = [], rooms = [], charts = {}, currentUser = null;
let parsedParticipantsExcel = [], parsedQuestionsExcel = [];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const token = () => localStorage.getItem('myexam_token');
const fmtDate = d => d ? new Date(d).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
const badge = s => `<span class="badge ${s==='active'?'active':s==='closed'?'closed':''}">${esc(s)}</span>`;
const resultBadge = show => show ? `<span class="badge closed">Langsung Tampil</span>` : `<span class="badge active">Disembunyikan</span>`;

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token()}`, ...(opts.headers||{}) }});
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { localStorage.clear(); location.reload(); return; }
  if (!res.ok) throw new Error(data.message || 'Terjadi kesalahan');
  return data;
}

function openModal(title, body, onSubmit, submitLabel = 'Simpan') {
  $('#modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal">
    <div class="modal-head"><h3>${title}</h3><button class="close-btn" onclick="closeModal()">×</button></div>
    <form id="modalForm">${body}<div class="row" style="justify-content:flex-end;margin-top:16px">
    <button type="button" class="btn outline" onclick="closeModal()">Batal</button>
    <button class="btn primary">${submitLabel}</button></div></form></div></div>`;
  $('#modalForm').onsubmit = async e => {
    e.preventDefault();
    try { await onSubmit(new FormData(e.target)); closeModal(); } catch(err){ alert(err.message); }
  };
}
function closeModal(){ $('#modalRoot').innerHTML=''; }
window.closeModal = closeModal;

/* ---------------- EXCEL <-> JSON HELPERS (SheetJS) ---------------- */
function readSpreadsheetFile(file) {
  return new Promise((resolve, reject) => {
    if (!window.XLSX) return reject(new Error('Library Excel belum termuat. Periksa koneksi internet.'));
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
        resolve(rows);
      } catch (err) { reject(err); }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsArrayBuffer(file);
  });
}

// Ambil kolom Excel secara fleksibel tanpa peduli huruf besar/kecil/spasi
function pickCol(row, aliases) {
  const normKey = k => String(k).toLowerCase().replace(/[\s_-]+/g, '');
  const map = {};
  Object.keys(row).forEach(k => { map[normKey(k)] = row[k]; });
  for (const a of aliases) {
    const v = map[normKey(a)];
    if (v !== undefined && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}

function mapParticipantRows(rows) {
  return rows.map(r => ({
    nis: pickCol(r, ['NIS', 'NISN', 'NomorInduk']),
    name: pickCol(r, ['Nama', 'Name', 'NamaLengkap', 'NamaSiswa']),
    class_name: pickCol(r, ['Kelas', 'Class', 'ClassName', 'Rombel']) || null,
    gender: pickCol(r, ['JK', 'Gender', 'JenisKelamin']) || null,
  })).filter(p => p.nis && p.name);
}

function mapQuestionRows(rows) {
  return rows.map(r => {
    const type = (pickCol(r, ['Tipe', 'Type', 'Jenis']) || 'pg').toLowerCase();
    const rawKey = pickCol(r, ['Kunci', 'KunciJawaban', 'CorrectAnswer', 'Jawaban']);
    const options = [];
    ['A', 'B', 'C', 'D', 'E'].forEach(letter => {
      const txt = pickCol(r, [`Opsi${letter}`, `Pilihan${letter}`, letter]);
      if (txt) options.push({ key: letter, text: txt });
    });
    if (type === 'benar_salah' && !options.length) {
      options.push({ key: 'B', text: 'Benar' }, { key: 'S', text: 'Salah' });
    }
    const correct_answer = type === 'pgk'
      ? rawKey.split(',').map(x => x.trim().toUpperCase()).filter(Boolean)
      : (type === 'essay' ? (rawKey || null) : rawKey.toUpperCase());

    return {
      subject_code: pickCol(r, ['KodeMapel', 'Mapel', 'SubjectCode']).toUpperCase(),
      type,
      difficulty: (pickCol(r, ['Level', 'Kesulitan', 'Difficulty']) || 'sedang').toLowerCase(),
      points: Number(pickCol(r, ['Poin', 'Points', 'Bobot']) || 10),
      question_text: pickCol(r, ['Pertanyaan', 'Soal', 'Question', 'QuestionText']),
      options: type === 'essay' ? [] : options,
      correct_answer,
      explanation: pickCol(r, ['Pembahasan', 'Explanation']) || null,
    };
  }).filter(q => q.question_text);
}

function downloadExcel(filename, sheetName, sampleRows) {
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
}

/* ---------------- NAVIGATION & SECURITY CHECK ---------------- */
const titles = {
  overview:['Ringkasan','Gambaran umum pelaksanaan ujian'],
  rooms:['Room Ujian','Kelola jadwal, token, soal, peserta, dan visibilitas nilai'],
  questions:['Bank Soal','Editor soal & import dari Excel'],
  subjects:['Mata Pelajaran','Kelola mapel untuk soal dan room'],
  participants:['Peserta','Data siswa & import Excel'],
  results:['Hasil Ujian','Nilai per room, mapel, dan siswa (otomatis menarik ujian habis waktu)'],
  analytics:['Analisis','Distribusi nilai dan analisis butir soal'],
  security:['Keamanan & Akun','Ganti password, cek konfigurasi produksi, dan kelola guru']
};

function showPage(name){
  document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active', b.dataset.page===name));
  $('#page-'+name).classList.remove('hidden');
  $('#pageTitle').textContent = titles[name][0]; $('#pageSub').textContent = titles[name][1];
  ({overview:loadOverview, rooms:loadRooms, questions:loadQuestions, subjects:loadSubjects,
    participants:loadParticipants, results:loadResultsPage, analytics:loadAnalyticsPage, security:loadSecurityPage}[name]||(()=>{}))();
}
window.showPage = showPage;
document.querySelectorAll('.nav-btn').forEach(b=>b.onclick=()=>showPage(b.dataset.page));

async function checkSecurityBanner() {
  try {
    const s = await api('/api/auth/security-status');
    const issues = [];
    if (s.jwt_weak) issues.push('<code>JWT_SECRET</code> di server masih default/kurang dari 32 karakter');
    if (s.default_password_active) issues.push('Password akun Anda masih menggunakan default <code>admin123</code>');
    const banner = $('#securityBanner');
    if (issues.length) {
      banner.classList.remove('hidden');
      banner.innerHTML = `<div><strong>Peringatan Keamanan Produksi:</strong> ${issues.join(' · ')}.</div>
        <button class="btn small outline" onclick="showPage('security')">Perbaiki Sekarang</button>`;
    } else {
      banner.classList.add('hidden');
    }
    return s;
  } catch { return null; }
}

function stat(label, value, sub=''){ return `<div class="stat"><small>${label}</small><strong>${value}</strong><span>${sub}</span></div>`; }
function subjectOptions(selected=''){ return subjects.map(s=>`<option value="${s.id}" ${s.id===selected?'selected':''}>${esc(s.code)} — ${esc(s.name)}</option>`).join(''); }
function roomOptions(sel){ return rooms.map(r=>`<option value="${r.id}" ${r.id===sel?'selected':''}>${esc(r.name)} (${esc(r.subject_name||'-')})</option>`).join(''); }

async function loadBase(){
  subjects = await api('/api/subjects'); rooms = await api('/api/rooms');
  $('#filterSubject').innerHTML = '<option value="">Semua Mapel</option>' + subjectOptions($('#filterSubject').value);
  $('#resultRoomSelect').innerHTML = roomOptions($('#resultRoomSelect').value);
  $('#analyticsRoomSelect').innerHTML = roomOptions($('#analyticsRoomSelect').value);
}

/* ---------------- OVERVIEW & ROOMS ---------------- */
async function loadOverview(){
  await loadBase(); checkSecurityBanner();
  const d = await api('/api/analytics/overview');
  $('#statsGrid').innerHTML = stat('Room Ujian', d.total_rooms, `${d.active_rooms} sedang aktif`)
    + stat('Peserta Terdaftar', d.total_participants, `${d.total_submitted} sudah mengumpulkan`)
    + stat('Bank Soal', d.total_questions, `${d.total_subjects} mata pelajaran`)
    + stat('Rata-rata Nilai', d.avg_score, `${d.in_progress} sedang mengerjakan`);
  $('#overviewRooms').innerHTML = rooms.slice(0,6).map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td><code>${esc(r.code)}</code></td>
    <td>${esc(r.subject_name||'-')}</td><td>${resultBadge(r.show_result)}</td><td>${badge(r.status)}</td><td>${r.participant_count}</td><td>${r.submitted_count}</td></tr>`).join('') || '<tr><td colspan="7">Belum ada room.</td></tr>';
}

async function loadRooms(){
  await loadBase();
  $('#roomsTable').innerHTML = rooms.map(r=>`<tr>
    <td><strong>${esc(r.name)}</strong><br><span class="muted">${esc(r.description||'')}</span></td>
    <td><code>${esc(r.code)}</code><br><span class="muted">Token: ${esc(r.token||'-')}</span></td>
    <td>${esc(r.subject_name||'-')}</td><td>${fmtDate(r.start_at)}<br><span class="muted">s/d ${fmtDate(r.end_at)}</span></td>
    <td>${r.duration_minutes} mnt</td><td>${resultBadge(r.show_result)}</td><td>${badge(r.status)}</td><td>${r.question_count}</td><td>${r.participant_count}</td>
    <td><div class="row" style="flex-wrap:wrap">
      <button class="btn small outline" onclick="editRoom('${r.id}')">Edit</button>
      <button class="btn small outline" onclick="assignQuestions('${r.id}')">Soal</button>
      <button class="btn small outline" onclick="assignParticipants('${r.id}')">Peserta</button>
      <button class="btn small outline" onclick="toggleRoom('${r.id}','${r.status==='active'?'closed':'active'}')">${r.status==='active'?'Tutup':'Buka'}</button>
      <button class="btn small danger" onclick="deleteRoom('${r.id}')">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="10">Belum ada room.</td></tr>';
}

function roomForm(r={}){
  const local = d => d ? new Date(d).toISOString().slice(0,16) : '';
  return `<div class="form-grid">
    <label>Nama Room<input name="name" required value="${esc(r.name||'')}" placeholder="Ujian Akhir Semester"></label>
    <label>Mata Pelajaran<select name="subject_id"><option value="">— Pilih —</option>${subjectOptions(r.subject_id||'')}</select></label>
    <label>Mulai<input type="datetime-local" name="start_at" value="${local(r.start_at)}"></label>
    <label>Selesai<input type="datetime-local" name="end_at" value="${local(r.end_at)}"></label>
    <label>Durasi (menit)<input type="number" name="duration_minutes" value="${r.duration_minutes||60}"></label>
    <label>Token Room<input name="token" value="${esc(r.token||'')}" placeholder="Disarankan diisi"></label>
    <label>Nilai Lulus (KKM)<input type="number" name="passing_grade" value="${r.passing_grade||75}"></label>
    <label>Status<select name="status"><option value="draft" ${r.status==='draft'?'selected':''}>Draft</option><option value="active" ${r.status==='active'?'selected':''}>Aktif</option><option value="closed" ${r.status==='closed'?'selected':''}>Ditutup</option></select></label></div>
    <label>Deskripsi<textarea name="description" rows="2">${esc(r.description||'')}</textarea></label>
    <label style="font-weight:500"><input type="checkbox" name="shuffle_questions" style="width:auto" ${r.shuffle_questions!==false?'checked':''}> Acak urutan soal</label>
    <label style="font-weight:500"><input type="checkbox" name="shuffle_options" style="width:auto" ${r.shuffle_options!==false?'checked':''}> Acak pilihan jawaban</label>
    <label style="font-weight:500"><input type="checkbox" name="show_result" style="width:auto" ${r.show_result===true?'checked':''}> Tampilkan nilai langsung ke peserta setelah submit (biarkan kosong agar nilai dirahasiakan)</label>`;
}
function roomPayload(fd){
  const o=Object.fromEntries(fd);
  o.shuffle_questions=!!fd.get('shuffle_questions');
  o.shuffle_options=!!fd.get('shuffle_options');
  o.show_result=!!fd.get('show_result'); // Default false
  o.start_at=o.start_at?new Date(o.start_at).toISOString():null;
  o.end_at=o.end_at?new Date(o.end_at).toISOString():null;
  return o;
}
$('#btnAddRoom').onclick = () => openModal('Buat Room Ujian', roomForm({ show_result: false }), async fd => { await api('/api/rooms',{method:'POST',body:JSON.stringify(roomPayload(fd))}); loadRooms(); });
window.editRoom = async id => { const r=rooms.find(x=>x.id===id); openModal('Edit Room', roomForm(r), async fd=>{ await api('/api/rooms/'+id,{method:'PUT',body:JSON.stringify(roomPayload(fd))}); loadRooms(); }); };
window.toggleRoom = async (id,status)=>{ await api(`/api/rooms/${id}/status`,{method:'PATCH',body:JSON.stringify({status})}); loadRooms(); };
window.deleteRoom = async id => { if(confirm('Hapus room ini beserta hasilnya?')){ await api('/api/rooms/'+id,{method:'DELETE'}); loadRooms(); } };
window.assignQuestions = async id => {
  const room = rooms.find(x=>x.id===id); const qs = await api('/api/questions?subject_id='+(room.subject_id||''));
  const detail = await api('/api/rooms/'+id); const selected = new Set(detail.questions.map(q=>q.id));
  openModal('Pilih Soal — '+esc(room.name), `<div class="check-list">${qs.map(q=>`<label><input type="checkbox" name="q" value="${q.id}" ${selected.has(q.id)?'checked':''}><span>${esc(q.question_text.slice(0,110))} <span class="muted">(${q.points} poin)</span></span></label>`).join('')||'Tidak ada soal untuk mapel ini.'}</div>`,
    async fd=>{ await api(`/api/rooms/${id}/questions`,{method:'POST',body:JSON.stringify({question_ids:fd.getAll('q')})}); loadRooms(); });
};
window.assignParticipants = async id => {
  const ps = await api('/api/participants'); const detail = await api('/api/rooms/'+id); const selected = new Set(detail.participants.map(p=>p.id));
  openModal('Pilih Peserta', `<div class="check-list">${ps.map(p=>`<label><input type="checkbox" name="p" value="${p.id}" ${selected.has(p.id)?'checked':''}><span>${esc(p.name)} — ${esc(p.nis)} <span class="muted">${esc(p.class_name||'')}</span></span></label>`).join('')}</div>
    <p class="muted">Jika tidak memilih peserta sama sekali, semua NIS terdaftar dapat masuk (selama kode & token benar).</p>`,
    async fd=>{ await api(`/api/rooms/${id}/participants`,{method:'POST',body:JSON.stringify({participant_ids:fd.getAll('p')})}); loadRooms(); });
};

/* ---------------- QUESTIONS + EXCEL IMPORT ---------------- */
async function loadQuestions(){
  await loadBase();
  const qs = await api(`/api/questions?subject_id=${$('#filterSubject').value}&search=${encodeURIComponent($('#searchQuestion').value||'')}`);
  $('#questionsTable').innerHTML = qs.map(q=>`<tr><td>${esc(q.question_text.slice(0,130))}${q.question_text.length>130?'...':''}</td>
    <td>${esc(q.subject_name||'-')}</td><td>${esc(q.type.toUpperCase())}</td><td>${esc(q.difficulty)}</td><td>${q.points}</td>
    <td><code>${esc(Array.isArray(q.correct_answer)?q.correct_answer.join(', '):q.correct_answer??'-')}</code></td>
    <td><div class="row"><button class="btn small outline" onclick="editQuestion('${q.id}')">Edit</button>
    <button class="btn small danger" onclick="deleteQuestion('${q.id}')">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="7">Belum ada soal.</td></tr>';
}
$('#filterSubject').onchange = loadQuestions; $('#searchQuestion').oninput = loadQuestions;

$('#btnTemplateQuestions').onclick = () => {
  downloadExcel('template-soal-myexam.xlsx', 'BankSoal', [
    { Kode_Mapel: 'MTK', Tipe: 'pg', Level: 'mudah', Poin: 10, Pertanyaan: 'Hasil dari 12 x 8 adalah...', Opsi_A: '86', Opsi_B: '96', Opsi_C: '106', Opsi_D: '112', Opsi_E: '', Kunci: 'B', Pembahasan: '12 dikali 8 = 96' },
    { Kode_Mapel: 'MTK', Tipe: 'pgk', Level: 'sedang', Poin: 15, Pertanyaan: 'Manakah yang merupakan bilangan prima?', Opsi_A: '2', Opsi_B: '4', Opsi_C: '7', Opsi_D: '9', Opsi_E: '', Kunci: 'A,C', Pembahasan: '2 dan 7 hanya habis dibagi 1 dan dirinya sendiri' },
    { Kode_Mapel: 'MTK', Tipe: 'essay', Level: 'sulit', Poin: 25, Pertanyaan: 'Jelaskan teorema Pythagoras!', Opsi_A: '', Opsi_B: '', Opsi_C: '', Opsi_D: '', Opsi_E: '', Kunci: '', Pembahasan: 'a^2 + b^2 = c^2' },
  ]);
};

$('#btnImportQuestions').onclick = async () => {
  await loadBase();
  parsedQuestionsExcel = [];
  openModal('Import Soal dari Excel / CSV', `
    <label>Mapel Cadangan (dipakai jika kolom <code>Kode_Mapel</code> di Excel kosong)
      <select name="default_subject_id"><option value="">— Sesuai Kode_Mapel Excel —</option>${subjectOptions()}</select>
    </label>
    <div class="dropzone">
      <input type="file" id="modalExcelQuestions" accept=".xlsx,.xls,.csv" required>
      <div id="questionExcelPreview" class="muted">Pilih file Excel sesuai template untuk melihat pratinjau JSON.</div>
    </div>`,
    async fd => {
      if (!parsedQuestionsExcel.length) throw new Error('Tidak ada baris soal valid di file Excel.');
      const d = await api('/api/questions/bulk/import', {
        method: 'POST',
        body: JSON.stringify({ questions: parsedQuestionsExcel, default_subject_id: fd.get('default_subject_id') || null }),
      });
      alert(d.message);
      loadQuestions();
    }, 'Import ke Bank Soal'
  );

  $('#modalExcelQuestions').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const raw = await readSpreadsheetFile(file);
      parsedQuestionsExcel = mapQuestionRows(raw);
      $('#questionExcelPreview').innerHTML = parsedQuestionsExcel.length
        ? `<strong>${parsedQuestionsExcel.length} soal siap diimpor.</strong> Contoh: "${esc(parsedQuestionsExcel[0].question_text.slice(0, 70))}..."`
        : '<span class="error">Kolom Pertanyaan tidak ditemukan. Gunakan Template Excel.</span>';
    } catch (err) { $('#questionExcelPreview').textContent = err.message; }
  };
};

function questionForm(q={}){
  const opts = Array.isArray(q.options) ? q.options.map(o=>`${o.key}. ${o.text}`).join('\n') : '';
  const correct = Array.isArray(q.correct_answer) ? q.correct_answer.join(',') : (q.correct_answer||'');
  return `<label>Mata Pelajaran<select name="subject_id"><option value="">— Pilih —</option>${subjectOptions(q.subject_id||'')}</select></label>
  <div class="form-grid"><label>Tipe<select name="type"><option value="pg" ${q.type==='pg'?'selected':''}>Pilihan Ganda</option><option value="pgk" ${q.type==='pgk'?'selected':''}>PG Kompleks</option><option value="benar_salah" ${q.type==='benar_salah'?'selected':''}>Benar / Salah</option><option value="essay" ${q.type==='essay'?'selected':''}>Essay</option></select></label>
  <label>Level<select name="difficulty"><option ${q.difficulty==='mudah'?'selected':''}>mudah</option><option ${(!q.difficulty||q.difficulty==='sedang')?'selected':''}>sedang</option><option ${q.difficulty==='sulit'?'selected':''}>sulit</option></select></label>
  <label>Poin<input type="number" name="points" value="${q.points||10}"></label>
  <label>Kunci Jawaban<input name="correct_answer" value="${esc(correct)}" placeholder="A atau A,C untuk PGK"></label></div>
  <label>Pertanyaan<textarea name="question_text" rows="4" required>${esc(q.question_text||'')}</textarea></label>
  <label>Pilihan (satu baris satu pilihan)<textarea name="options" rows="5" placeholder="A. Jakarta&#10;B. Bandung&#10;C. Surabaya&#10;D. Medan">${esc(opts)}</textarea></label>
  <label>Pembahasan<textarea name="explanation" rows="3">${esc(q.explanation||'')}</textarea></label>`;
}
function questionPayload(fd){
  const o=Object.fromEntries(fd);
  o.options = (o.options||'').split('\n').filter(x=>x.trim()).map(line=>{
    const m=line.trim().match(/^([A-Ea-eBbSs])[\.\:\)]\s*(.*)$/);
    return m?{key:m[1].toUpperCase(),text:m[2]}:{key:'',text:line.trim()};
  });
  o.correct_answer = o.type==='pgk' ? o.correct_answer.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean) : o.correct_answer.trim().toUpperCase();
  return o;
}
$('#btnAddQuestion').onclick = () => openModal('Tulis Soal Baru', questionForm(), async fd=>{ await api('/api/questions',{method:'POST',body:JSON.stringify(questionPayload(fd))}); loadQuestions(); });
window.editQuestion = async id => { const q=await api('/api/questions/'+id); openModal('Edit Soal', questionForm(q), async fd=>{ await api('/api/questions/'+id,{method:'PUT',body:JSON.stringify(questionPayload(fd))}); loadQuestions(); }); };
window.deleteQuestion = async id => { if(confirm('Hapus soal ini?')){ await api('/api/questions/'+id,{method:'DELETE'}); loadQuestions(); } };

/* ---------------- SUBJECTS & PARTICIPANTS (EXCEL -> JSON -> /BULK) ---------------- */
async function loadSubjects(){
  await loadBase();
  $('#subjectsTable').innerHTML = subjects.map(s=>`<tr><td><code>${esc(s.code)}</code></td><td><strong>${esc(s.name)}</strong></td><td>${s.question_count}</td>
    <td><button class="btn small danger" onclick="deleteSubject('${s.id}')">Hapus</button></td></tr>`).join('');
}
window.deleteSubject = async id => { if(confirm('Hapus mapel ini?')){ await api('/api/subjects/'+id,{method:'DELETE'}); loadSubjects(); } };
$('#subjectForm').onsubmit = async e=>{ e.preventDefault(); await api('/api/subjects',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))}); e.target.reset(); loadSubjects(); };

async function loadParticipants(){
  const ps = await api('/api/participants');
  $('#participantsTable').innerHTML = ps.map(p=>`<tr><td><code>${esc(p.nis)}</code></td><td><strong>${esc(p.name)}</strong></td><td>${esc(p.class_name||'-')}</td><td>${esc(p.gender||'-')}</td>
    <td><button class="btn small danger" onclick="deleteParticipant('${p.id}')">Hapus</button></td></tr>`).join('') || '<tr><td colspan="5">Belum ada peserta.</td></tr>';
}
window.deleteParticipant = async id => { if(confirm('Hapus peserta ini?')){ await api('/api/participants/'+id,{method:'DELETE'}); loadParticipants(); } };
$('#participantForm').onsubmit = async e=>{ e.preventDefault(); await api('/api/participants',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))}); e.target.reset(); loadParticipants(); };

$('#btnTemplateParticipants').onclick = () => {
  downloadExcel('template-peserta-myexam.xlsx', 'Peserta', [
    { NIS: '2025001', Nama: 'Budi Santoso', Kelas: 'XII RPL 1', JK: 'L' },
    { NIS: '2025002', Nama: 'Siti Aminah', Kelas: 'XII RPL 1', JK: 'P' },
  ]);
};

$('#excelParticipantFile').onchange = async e => {
  const file = e.target.files[0];
  parsedParticipantsExcel = [];
  $('#btnUploadParticipantsExcel').disabled = true;
  if (!file) return;
  try {
    const raw = await readSpreadsheetFile(file);
    parsedParticipantsExcel = mapParticipantRows(raw);
    if (!parsedParticipantsExcel.length) {
      $('#participantExcelInfo').innerHTML = '<span class="error">Tidak ada kolom NIS & Nama yang valid ditemukan.</span>';
      return;
    }
    $('#participantExcelInfo').innerHTML = `<strong>${parsedParticipantsExcel.length} peserta siap diimpor</strong> (contoh: ${esc(parsedParticipantsExcel[0].nis)} — ${esc(parsedParticipantsExcel[0].name)})`;
    $('#btnUploadParticipantsExcel').disabled = false;
  } catch (err) {
    $('#participantExcelInfo').textContent = 'Gagal membaca Excel: ' + err.message;
  }
};

$('#btnUploadParticipantsExcel').onclick = async () => {
  if (!parsedParticipantsExcel.length) return;
  try {
    const d = await api('/api/participants/bulk', {
      method: 'POST',
      body: JSON.stringify({ participants: parsedParticipantsExcel }),
    });
    alert(d.message);
    parsedParticipantsExcel = [];
    $('#excelParticipantFile').value = '';
    $('#btnUploadParticipantsExcel').disabled = true;
    $('#participantExcelInfo').textContent = 'Pilih file .xlsx, .xls, atau .csv';
    loadParticipants();
  } catch (err) { alert(err.message); }
};

/* ---------------- RESULTS & ANALYTICS ---------------- */
async function loadResultsPage(){ await loadBase(); if($('#resultRoomSelect').value) loadResults(); }
async function loadResults(){
  const roomId = $('#resultRoomSelect').value; if(!roomId) return;
  const rows = await api('/api/results/room/'+roomId);
  const done = rows.filter(r=>r.submitted_at);
  const avg = done.length ? (done.reduce((s,r)=>s+Number(r.score),0)/done.length).toFixed(1) : 0;
  $('#resultStats').innerHTML = stat('Total Peserta', rows.length) + stat('Sudah Submit', done.length) + stat('Rata-rata', avg) + stat('Nilai Tertinggi', done.length?Math.max(...done.map(r=>Number(r.score))):0);
  $('#resultsTable').innerHTML = rows.map((x,i)=>`<tr><td>${i+1}</td><td><strong>${esc(x.participant_name)}</strong><br><code>${esc(x.nis)}</code></td>
    <td>${esc(x.class_name||'-')}</td><td>${esc(x.subject_name||'-')}</td><td><span class="score">${x.submitted_at?x.score:'-'}</span></td>
    <td>${x.submitted_at?(Number(x.score)>=x.passing_grade?'<span class="badge active">Lulus</span>':'<span class="badge closed">Belum Lulus</span>'):'<span class="badge">Berlangsung</span>'}</td>
    <td>${x.violation_count}</td><td>${fmtDate(x.submitted_at)}</td>
    <td>${x.submitted_at?`<button class="btn small outline" onclick="viewAttempt('${x.attempt_id}')">Detail</button>`:''}</td></tr>`).join('') || '<tr><td colspan="9">Belum ada hasil.</td></tr>';
}
window.viewAttempt = async id => {
  const d=await api('/api/results/attempt/'+id);
  openModal('Detail — '+esc(d.participant_name), d.answers.map((a,i)=>`<div style="border-bottom:1px solid #EEE8D8;padding:10px 0"><strong>${i+1}. ${esc(a.question_text)}</strong>
  <p class="muted">Jawaban: ${esc(JSON.stringify(a.answer))} · Kunci: ${esc(JSON.stringify(a.correct_answer))} · Poin: ${a.points_earned}/${a.max_points} ${a.is_correct===true?'· Benar':a.is_correct===false?'· Salah':'· Essay'}</p>
  ${a.type==='essay'?`<div class="row"><input type="number" id="grade_${a.id}" value="${a.points_earned}" max="${a.max_points}" style="width:90px;margin:0"><button type="button" class="btn small outline" onclick="gradeEssay('${a.id}','${id}')">Simpan Poin Essay</button></div>`:''}</div>`).join('')||'Tidak ada jawaban.', async()=>{}, 'Tutup');
};
window.gradeEssay = async (answerId, attemptId) => {
  const pts = Number(document.getElementById('grade_'+answerId).value || 0);
  await api('/api/results/grade/'+answerId, { method:'PATCH', body:JSON.stringify({ points_earned: pts }) });
  viewAttempt(attemptId); loadResults();
};
$('#btnLoadResults').onclick = loadResults;
$('#btnExport').onclick = async () => {
  const id = $('#resultRoomSelect').value; if(!id) return;
  const res = await fetch('/api/results/room/'+id+'/export.csv',{headers:{Authorization:`Bearer ${token()}`}});
  const blob = await res.blob(); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='hasil-myexam.csv'; a.click();
};

async function loadAnalyticsPage(){ await loadBase(); if($('#analyticsRoomSelect').value) loadAnalytics(); }
async function loadAnalytics(){
  const id = $('#analyticsRoomSelect').value; if(!id) return;
  const d = await api('/api/analytics/room/'+id);
  $('#analyticsStats').innerHTML = stat('Rata-rata', d.average, 'Median '+d.median) + stat('Tertinggi', d.highest, 'Terendah '+d.lowest)
    + stat('Kelulusan', d.pass_rate+'%', 'KKM '+d.room.passing_grade) + stat('Penyelesaian', d.completion_rate+'%', d.total_submitted+' submit');
  $('#questionAnalysisTable').innerHTML = d.per_question.map(q=>`<tr><td>${esc(q.question_text)}...</td><td>${esc(q.type)}</td><td>${esc(q.difficulty)}</td>
    <td>${q.answered}</td><td><strong>${q.correct_percent}%</strong></td><td>${Number(q.correct_percent)<40?'Sulit — perlu ditinjau':Number(q.correct_percent)>85?'Mudah':'Proporsional'}</td></tr>`).join('');
  if(window.Chart){
    Object.values(charts).forEach(c=>c.destroy()); charts={};
    const colors=['#A84A3A','#C98A4B','#D9C58A','#8A9A7B','#5F7261'];
    charts.dist = new Chart($('#chartDist'),{type:'bar',data:{labels:d.distribution.map(x=>x.label),datasets:[{label:'Siswa',data:d.distribution.map(x=>x.count),backgroundColor:colors,borderRadius:6}]},options:{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{stepSize:1}}}}});
    charts.q = new Chart($('#chartQuestion'),{type:'bar',data:{labels:d.per_question.map((_,i)=>'Soal '+(i+1)),datasets:[{label:'% Benar',data:d.per_question.map(x=>x.correct_percent),backgroundColor:'#5F7261',borderRadius:5}]},options:{indexAxis:'y',scales:{x:{min:0,max:100}}}});
  }
}
$('#btnLoadAnalytics').onclick = loadAnalytics;

/* ---------------- SECURITY & ACCOUNT PAGE ---------------- */
async function loadSecurityPage() {
  const s = await checkSecurityBanner();
  if (s) {
    $('#securityChecklist').innerHTML = `
      <div>${s.jwt_weak ? '✗ <strong>JWT_SECRET masih lemah</strong> — jalankan <code>npm run generate-secret</code> & pasang di Railway Variables' : '✓ <strong>JWT_SECRET kuat</strong> (≥ 32 karakter)'}</div>
      <div>${s.default_password_active ? '✗ <strong>Password masih default</strong> — segera ganti melalui formulir di atas' : '✓ <strong>Password admin aman</strong> (bukan default)'}</div>
      <div>${s.rooms_showing_result > 0 ? `! ${s.rooms_showing_result} room menyalakan <code>show_result=true</code>` : '✓ Semua room menyembunyikan nilai langsung (<code>show_result=false</code>)'}</div>
    `;
  }
  const isAdmin = currentUser?.role === 'admin';
  $('#adminUsersCard').classList.toggle('hidden', !isAdmin);
  if (isAdmin) {
    const users = await api('/api/auth/users');
    $('#usersTable').innerHTML = users.map(u => `<tr>
      <td><strong>${esc(u.name)}</strong></td><td>${esc(u.email)}</td><td><span class="badge">${esc(u.role)}</span></td>
      <td>${u.id !== currentUser.id ? `<button class="btn small danger" onclick="deleteUser('${u.id}')">Hapus</button>` : '<span class="muted">Anda</span>'}</td>
    </tr>`).join('');
  }
}

$('#passwordForm').onsubmit = async e => {
  e.preventDefault();
  try {
    const d = await api('/api/auth/change-password', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    alert(d.message); e.target.reset(); loadSecurityPage();
  } catch (err) { alert(err.message); }
};

$('#registerUserForm').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('/api/auth/register', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    e.target.reset(); loadSecurityPage();
  } catch (err) { alert(err.message); }
};
window.deleteUser = async id => {
  if (confirm('Hapus akun pengelola ini?')) { await api('/api/auth/users/'+id, { method:'DELETE' }); loadSecurityPage(); }
};

/* ---------------- AUTH ENTRY ---------------- */
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); $('#loginError').textContent='';
  try {
    const fd = Object.fromEntries(new FormData(e.target));
    const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fd)});
    const data = await res.json(); if(!res.ok) throw new Error(data.message);
    localStorage.setItem('myexam_token', data.token); localStorage.setItem('myexam_user', JSON.stringify(data.user));
    enterApp(data.user);
  } catch(err){ $('#loginError').textContent = err.message; }
};
$('#btnLogout').onclick = () => { localStorage.clear(); location.reload(); };

function enterApp(user){
  currentUser = user;
  $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  $('#userInfo').innerHTML = `<strong style="color:var(--text)">${esc(user.name)}</strong><br>${esc(user.email)} · ${esc(user.role)}`;
  showPage('overview');
}
(function init(){
  const saved = localStorage.getItem('myexam_user');
  if(token() && saved) enterApp(JSON.parse(saved));
})();
