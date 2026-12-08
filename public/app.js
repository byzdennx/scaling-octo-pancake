let subjects = [], rooms = [], charts = {};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const token = () => localStorage.getItem('myexam_token');
const fmtDate = d => d ? new Date(d).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
const badge = s => `<span class="badge ${s==='active'?'active':s==='closed'?'closed':''}">${esc(s)}</span>`;

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token()}`, ...(opts.headers||{}) }});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Terjadi kesalahan');
  return data;
}
function openModal(title, body, onSubmit) {
  $('#modalRoot').innerHTML = `<div class="modal-overlay"><div class="modal">
    <div class="modal-head"><h3>${title}</h3><button class="close-btn" onclick="closeModal()">×</button></div>
    <form id="modalForm">${body}<div class="row" style="justify-content:flex-end;margin-top:16px">
    <button type="button" class="btn outline" onclick="closeModal()">Batal</button>
    <button class="btn primary">Simpan</button></div></form></div></div>`;
  $('#modalForm').onsubmit = async e => { e.preventDefault(); try { await onSubmit(new FormData(e.target)); closeModal(); } catch(err){ alert(err.message); } };
}
function closeModal(){ $('#modalRoot').innerHTML=''; }
window.closeModal = closeModal;

const titles = { overview:['Ringkasan','Gambaran umum pelaksanaan ujian'], rooms:['Room Ujian','Kelola jadwal, token, soal, dan peserta'],
  questions:['Bank Soal','Editor soal pilihan ganda, ganda kompleks, dan essay'], subjects:['Mata Pelajaran','Kelola mapel untuk soal dan room'],
  participants:['Peserta','Data siswa yang dapat mengikuti ujian'], results:['Hasil Ujian','Nilai per room, mapel, dan siswa'],
  analytics:['Analisis','Distribusi nilai dan analisis butir soal'] };

function showPage(name){
  document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active', b.dataset.page===name));
  $('#page-'+name).classList.remove('hidden');
  $('#pageTitle').textContent = titles[name][0]; $('#pageSub').textContent = titles[name][1];
  ({overview:loadOverview, rooms:loadRooms, questions:loadQuestions, subjects:loadSubjects,
    participants:loadParticipants, results:loadResultsPage, analytics:loadAnalyticsPage}[name]||(()=>{}))();
}
window.showPage = showPage;
document.querySelectorAll('.nav-btn').forEach(b=>b.onclick=()=>showPage(b.dataset.page));

function stat(label, value, sub=''){ return `<div class="stat"><small>${label}</small><strong>${value}</strong><span>${sub}</span></div>`; }
function subjectOptions(selected=''){ return subjects.map(s=>`<option value="${s.id}" ${s.id===selected?'selected':''}>${esc(s.code)} — ${esc(s.name)}</option>`).join(''); }
function roomOptions(sel){ return rooms.map(r=>`<option value="${r.id}" ${r.id===sel?'selected':''}>${esc(r.name)} (${esc(r.subject_name||'-')})</option>`).join(''); }

async function loadBase(){
  subjects = await api('/api/subjects'); rooms = await api('/api/rooms');
  $('#filterSubject').innerHTML = '<option value="">Semua Mapel</option>' + subjectOptions();
  $('#resultRoomSelect').innerHTML = roomOptions($('#resultRoomSelect').value);
  $('#analyticsRoomSelect').innerHTML = roomOptions($('#analyticsRoomSelect').value);
}

async function loadOverview(){
  await loadBase();
  const d = await api('/api/analytics/overview');
  $('#statsGrid').innerHTML = stat('Room Ujian', d.total_rooms, `${d.active_rooms} sedang aktif`)
    + stat('Peserta Terdaftar', d.total_participants, `${d.total_submitted} sudah mengumpulkan`)
    + stat('Bank Soal', d.total_questions, `${d.total_subjects} mata pelajaran`)
    + stat('Rata-rata Nilai', d.avg_score, `${d.in_progress} sedang mengerjakan`);
  $('#overviewRooms').innerHTML = rooms.slice(0,6).map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td><code>${esc(r.code)}</code></td>
    <td>${esc(r.subject_name||'-')}</td><td>${badge(r.status)}</td><td>${r.participant_count}</td><td>${r.submitted_count}</td></tr>`).join('') || '<tr><td colspan="6">Belum ada room.</td></tr>';
}

async function loadRooms(){
  await loadBase();
  $('#roomsTable').innerHTML = rooms.map(r=>`<tr>
    <td><strong>${esc(r.name)}</strong><br><span class="muted">${esc(r.description||'')}</span></td>
    <td><code>${esc(r.code)}</code><br><span class="muted">Token: ${esc(r.token||'-')}</span></td>
    <td>${esc(r.subject_name||'-')}</td><td>${fmtDate(r.start_at)}<br><span class="muted">s/d ${fmtDate(r.end_at)}</span></td>
    <td>${r.duration_minutes} mnt</td><td>${badge(r.status)}</td><td>${r.question_count}</td><td>${r.participant_count}</td>
    <td><div class="row" style="flex-wrap:wrap">
      <button class="btn small outline" onclick="editRoom('${r.id}')">Edit</button>
      <button class="btn small outline" onclick="assignQuestions('${r.id}')">Soal</button>
      <button class="btn small outline" onclick="assignParticipants('${r.id}')">Peserta</button>
      <button class="btn small outline" onclick="toggleRoom('${r.id}','${r.status==='active'?'closed':'active'}')">${r.status==='active'?'Tutup':'Buka'}</button>
      <button class="btn small danger" onclick="deleteRoom('${r.id}')">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="9">Belum ada room.</td></tr>';
}
function roomForm(r={}){
  const local = d => d ? new Date(d).toISOString().slice(0,16) : '';
  return `<div class="form-grid">
    <label>Nama Room<input name="name" required value="${esc(r.name||'')}" placeholder="Ujian Tengah Semester"></label>
    <label>Mata Pelajaran<select name="subject_id"><option value="">— Pilih —</option>${subjectOptions(r.subject_id||'')}</select></label>
    <label>Mulai<input type="datetime-local" name="start_at" value="${local(r.start_at)}"></label>
    <label>Selesai<input type="datetime-local" name="end_at" value="${local(r.end_at)}"></label>
    <label>Durasi (menit)<input type="number" name="duration_minutes" value="${r.duration_minutes||60}"></label>
    <label>Token Room<input name="token" value="${esc(r.token||'')}" placeholder="Opsional"></label>
    <label>Nilai Lulus<input type="number" name="passing_grade" value="${r.passing_grade||75}"></label>
    <label>Status<select name="status"><option value="draft" ${r.status==='draft'?'selected':''}>Draft</option><option value="active" ${r.status==='active'?'selected':''}>Aktif</option><option value="closed" ${r.status==='closed'?'selected':''}>Ditutup</option></select></label></div>
    <label>Deskripsi<textarea name="description" rows="3">${esc(r.description||'')}</textarea></label>
    <label style="font-weight:500"><input type="checkbox" name="shuffle_questions" style="width:auto" ${r.shuffle_questions!==false?'checked':''}> Acak urutan soal</label>
    <label style="font-weight:500"><input type="checkbox" name="shuffle_options" style="width:auto" ${r.shuffle_options!==false?'checked':''}> Acak pilihan jawaban</label>
    <label style="font-weight:500"><input type="checkbox" name="show_result" style="width:auto" ${r.show_result?'checked':''}> Tampilkan nilai langsung ke peserta</label>`;
}
function roomPayload(fd){ const o=Object.fromEntries(fd); o.shuffle_questions=!!fd.get('shuffle_questions'); o.shuffle_options=!!fd.get('shuffle_options'); o.show_result=!!fd.get('show_result');
  o.start_at=o.start_at?new Date(o.start_at).toISOString():null; o.end_at=o.end_at?new Date(o.end_at).toISOString():null; return o; }
$('#btnAddRoom').onclick = () => openModal('Buat Room Ujian', roomForm(), async fd => { await api('/api/rooms',{method:'POST',body:JSON.stringify(roomPayload(fd))}); loadRooms(); });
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
    <p class="muted">Jika tidak memilih peserta sama sekali, semua NIS terdaftar dapat masuk (selama token benar).</p>`,
    async fd=>{ await api(`/api/rooms/${id}/participants`,{method:'POST',body:JSON.stringify({participant_ids:fd.getAll('p')})}); loadRooms(); });
};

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
function questionForm(q={}){
  const opts = Array.isArray(q.options) ? q.options.map(o=>`${o.key}. ${o.text}`).join('\n') : '';
  const correct = Array.isArray(q.correct_answer) ? q.correct_answer.join(',') : (q.correct_answer||'');
  return `<label>Mata Pelajaran<select name="subject_id"><option value="">— Pilih —</option>${subjectOptions(q.subject_id||'')}</select></label>
  <div class="form-grid"><label>Tipe<select name="type"><option value="pg" ${q.type==='pg'?'selected':''}>Pilihan Ganda</option><option value="pgk" ${q.type==='pgk'?'selected':''}>PG Kompleks</option><option value="benar_salah" ${q.type==='benar_salah'?'selected':''}>Benar / Salah</option><option value="essay" ${q.type==='essay'?'selected':''}>Essay</option></select></label>
  <label>Level<select name="difficulty"><option ${q.difficulty==='mudah'?'selected':''}>mudah</option><option ${q.difficulty==='sedang'?'selected':''}>sedang</option><option ${q.difficulty==='sulit'?'selected':''}>sulit</option></select></label>
  <label>Poin<input type="number" name="points" value="${q.points||10}"></label>
  <label>Kunci Jawaban<input name="correct_answer" value="${esc(correct)}" placeholder="A atau A,C untuk PGK"></label></div>
  <label>Pertanyaan<textarea name="question_text" rows="4" required>${esc(q.question_text||'')}</textarea></label>
  <label>Pilihan (satu baris satu pilihan)<textarea name="options" rows="5" placeholder="A. Jakarta&#10;B. Bandung&#10;C. Surabaya&#10;D. Medan">${esc(opts)}</textarea></label>
  <label>Pembahasan<textarea name="explanation" rows="3">${esc(q.explanation||'')}</textarea></label>`;
}
function questionPayload(fd){ const o=Object.fromEntries(fd);
  o.options = (o.options||'').split('\n').filter(x=>x.trim()).map(line=>{ const m=line.trim().match(/^([A-Ea-e])[\.\:\)]\s*(.*)$/); return m?{key:m[1].toUpperCase(),text:m[2]}:{key:'',text:line.trim()}; });
  o.correct_answer = o.type==='pgk' ? o.correct_answer.split(',').map(x=>x.trim()).filter(Boolean) : o.correct_answer.trim(); return o; }
$('#btnAddQuestion').onclick = () => openModal('Tulis Soal Baru', questionForm(), async fd=>{ await api('/api/questions',{method:'POST',body:JSON.stringify(questionPayload(fd))}); loadQuestions(); });
window.editQuestion = async id => { const q=await api('/api/questions/'+id); openModal('Edit Soal', questionForm(q), async fd=>{ await api('/api/questions/'+id,{method:'PUT',body:JSON.stringify(questionPayload(fd))}); loadQuestions(); }); };
window.deleteQuestion = async id => { if(confirm('Hapus soal ini?')){ await api('/api/questions/'+id,{method:'DELETE'}); loadQuestions(); } };

async function loadSubjects(){
  await loadBase();
  $('#subjectsTable').innerHTML = subjects.map(s=>`<tr><td><code>${esc(s.code)}</code></td><td><strong>${esc(s.name)}</strong></td><td>${s.question_count}</td>
    <td><button class="btn small danger" onclick="deleteSubject('${s.id}')">Hapus</button></td></tr>`).join('');
}
window.deleteSubject = async id => { if(confirm('Hapus mapel ini?')){ await api('/api/subjects/'+id,{method:'DELETE'}); loadSubjects(); } };
$('#subjectForm').onsubmit = async e=>{ e.preventDefault(); await api('/api/subjects',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))}); e.target.reset(); loadSubjects(); };

async function loadParticipants(){
  const ps = await api('/api/participants');
  $('#participantsTable').innerHTML = ps.map(p=>`<tr><td><code>${esc(p.nis)}</code></td><td><strong>${esc(p.name)}</strong></td><td>${esc(p.class_name||'-')}</td>
    <td><button class="btn small danger" onclick="deleteParticipant('${p.id}')">Hapus</button></td></tr>`).join('');
}
window.deleteParticipant = async id => { if(confirm('Hapus peserta ini?')){ await api('/api/participants/'+id,{method:'DELETE'}); loadParticipants(); } };
$('#participantForm').onsubmit = async e=>{ e.preventDefault(); await api('/api/participants',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))}); e.target.reset(); loadParticipants(); };
$('#btnBulkParticipants').onclick = async ()=>{ try{ const items=JSON.parse($('#bulkParticipants').value); const d=await api('/api/participants/bulk',{method:'POST',body:JSON.stringify({participants:items})}); alert(d.message); loadParticipants(); }catch(e){ alert('JSON tidak valid: '+e.message); } };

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
window.viewAttempt = async id => { const d=await api('/api/results/attempt/'+id);
  openModal('Detail — '+esc(d.participant_name), d.answers.map((a,i)=>`<div style="border-bottom:1px solid #EEE8D8;padding:10px 0"><strong>${i+1}. ${esc(a.question_text)}</strong>
  <p class="muted">Jawaban: ${esc(JSON.stringify(a.answer))} · Kunci: ${esc(JSON.stringify(a.correct_answer))} · Poin: ${a.points_earned}/${a.max_points} ${a.is_correct===true?'· Benar':a.is_correct===false?'· Salah':'· Perlu dinilai'}</p></div>`).join('')||'Tidak ada jawaban.', async()=>{}); };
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
  $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  $('#userInfo').innerHTML = `<strong style="color:var(--text)">${esc(user.name)}</strong><br>${esc(user.email)} · ${esc(user.role)}`;
  showPage('overview');
}
(function init(){
  const saved = localStorage.getItem('myexam_user');
  if(token() && saved) enterApp(JSON.parse(saved));
})();
