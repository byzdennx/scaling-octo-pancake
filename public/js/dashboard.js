async function api(path) {
  const r = await fetch(path, { credentials: 'include' });
  if (r.status === 401) { location.href = '/index.html'; throw new Error('unauth'); }
  return r.json();
}

function fmtTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
}

async function load() {
  const stats = await api('/api/dashboard/stats');
  if (stats.ok) {
    const el = document.getElementById('stats');
    const d = stats.data;
    el.innerHTML = `
      <div class="stat"><div class="stat-label">Total Sekolah</div><div class="stat-value">${d.schools.total}</div></div>
      <div class="stat"><div class="stat-label">Disetujui</div><div class="stat-value">${d.schools.approved}</div></div>
      <div class="stat"><div class="stat-label">Menunggu</div><div class="stat-value">${d.schools.pending}</div></div>
      <div class="stat"><div class="stat-label">Instance Aktif 24j</div><div class="stat-value">${d.instances.active_24h}</div></div>
    `;
  }
  const inst = await api('/api/telemetry?limit=20');
  if (inst.ok) {
    document.querySelector('#instances tbody').innerHTML = inst.data.map((i) => `
      <tr>
        <td><code>${i.instance_id.slice(0, 12)}…</code></td>
        <td>${i.school_name || '—'}</td>
        <td>${i.domain || '—'}</td>
        <td>${i.version || '—'}</td>
        <td>${fmtTime(i.last_ping_at)}</td>
      </tr>`).join('') || '<tr><td colspan="5" class="muted">Belum ada instance.</td></tr>';
  }
  const audit = await api('/api/dashboard/audit-logs?limit=20');
  if (audit.ok) {
    document.querySelector('#audit tbody').innerHTML = audit.data.map((a) => `
      <tr>
        <td>${fmtTime(a.createdAt)}</td>
        <td>${a.actor}</td>
        <td>${a.action}</td>
        <td>${a.resource || '—'}${a.resource_id ? ' · ' + a.resource_id.slice(0, 8) : ''}</td>
        <td>${a.ip_address || '—'}</td>
      </tr>`).join('') || '<tr><td colspan="5" class="muted">Kosong.</td></tr>';
  }
}

document.getElementById('logout').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  location.href = '/index.html';
});

load();