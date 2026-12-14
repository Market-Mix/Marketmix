const $ = id => document.getElementById(id);
const fmtDate = d => d ? new Date(d).toLocaleString() : '—';

async function adminApi(path, { method = 'GET', body, raw } = {}) {
  const isFormData = body instanceof FormData;
  const r = await fetch(`${ADMIN_API_BASE}/admin${path}`, {
    method,
    headers: { ...getAdminAuthHeaders(), ...(body && !isFormData ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined
  });
  if (r.status === 401) {
    localStorage.removeItem('adminSession');
    localStorage.removeItem('adminToken');
    location.href = 'admin-login.html';
  }
  if (raw) return r;
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.message || `HTTP ${r.status}`);
  return j.data;
}

async function downloadAdmin(path, name) {
  const r = await adminApi(path, { raw: true });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Export failed');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
