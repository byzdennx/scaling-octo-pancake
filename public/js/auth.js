document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const err = document.getElementById('err');
  err.textContent = '';
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Login gagal');
    location.href = '/dashboard.html';
  } catch (ex) {
    err.textContent = ex.message;
  }
});