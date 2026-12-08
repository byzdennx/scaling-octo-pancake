async function api(path, opts = {}) {
  const r = await fetch(path, { credentials: 'include', ...opts });
  if (r.status === 401) { location.href = '/index.html'; throw new Error('unauth'); }
  return r.json();
}

const tbody = document.querySelector('#registry tbody');
const filter = document.getElementById('filter-status');
const search = document.getElementById('search');

function badge(status) {
  return `<span class="badge badge-${status}">${status}</span>`;
}

async function load() {
  const q = new URLSearchParams({ limit: '50' });
  if (filter.value) q.set('status', filter.value);
  if (search.value.trim()) q.set('q', search.value.trim());
  const res = await api('/api/registry?' + q.toString());
  if (!res.ok) return;
  tbody.innerHTML = res.data.map((r) => `
    <tr>
      <td>${r.school_name}</td>
      <td>${r.domain}</td>
      <td><span class="badge badge-code">${r.access_code}</span></td>
      <td>${badge(r.status)}</td>
      <td>
        <button class="btn btn-sm" data-act="approve" data-id="${r.id}" ${r.status === 'approved' ? 'disabled' : ''}>Setujui</button>
        <button class="btn btn-sm btn-warn" data-act="suspend" data-id="${r.id}">Suspend</button>
        <button class="btn btn-sm btn-danger" data-act="delete" data-id="${r.id}">Hapus</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="5" class="muted">Tidak ada data.</td></tr>';
}

tbody.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const { act, id } = btn.dataset;
  if (act === 'delete') {
    if (!confirm('Hapus entri ini? Tindakan tidak bisa dibatalkan.')) return;
    await api('/api/registry/' + id, { method: 'DELETE' });
  } else {
    const status = act === 'approve' ? 'approved' : 'suspended';
    await api('/api/registry/' + id + '/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
  }
  load();
});

filter.addEventListener('change', load);
search.addEventListener('input', () => { clearTimeout(search._t); search._t = setTimeout(load, 300); });

document.getElementById('logout').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  location.href = '/index.html';
});

load();