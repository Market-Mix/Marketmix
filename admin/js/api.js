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
    showToast('Your session expired.', 'warning', {
      duration: 0,
      actions: [{ label: 'Sign in', onClick: () => { location.href = 'admin-login.html'; } }]
    });
    throw new Error('Session expired');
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

const dtl = d => d ? new Date(new Date(d) - new Date(d).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
const iso = v => v ? new Date(v).toISOString() : null;

function formModal({ title, fields, values = {}, submitText = 'Save', onSubmit }) {
  const base = 'mt-1 w-full rounded-lg border px-3 py-2 text-sm';
  const inp = f => {
    const v = values[f.name] ?? f.default ?? '';
    if (f.type === 'textarea') return `<textarea name="${escapeHtml(f.name)}" rows="${f.rows || 3}" class="${base}" placeholder="${escapeHtml(f.placeholder || '')}">${escapeHtml(v)}</textarea>`;
    if (f.type === 'select') return `<select name="${escapeHtml(f.name)}" class="${base}">${(f.options || []).map(o => {
      const [a, b] = Array.isArray(o) ? o : [o, o];
      return `<option value="${escapeHtml(a)}" ${String(a) === String(v) ? 'selected' : ''}>${escapeHtml(b)}</option>`;
    }).join('')}</select>`;
    if (f.type === 'checkbox') return `<input type="checkbox" name="${escapeHtml(f.name)}" class="ml-2" ${v === true || v === 'true' ? 'checked' : ''}>`;
    return `<input name="${escapeHtml(f.name)}" type="${escapeHtml(f.type || 'text')}" ${f.type === 'file' ? 'accept="image/*"' : `value="${escapeHtml(v)}"`} ${f.step ? `step="${escapeHtml(f.step)}"` : ''} ${f.required ? 'required' : ''} class="${base}">`;
  };
  const el = document.createElement('div');
  el.className = 'fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4';
  el.innerHTML = `<form class="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-6">
    <h3 class="text-lg font-semibold">${escapeHtml(title)}</h3>
    ${fields.map(f => `<label class="block text-sm font-medium">${escapeHtml(f.label)}${inp(f)}</label>`).join('')}
    <p class="fm-err text-sm text-red-600"></p>
    <div class="flex justify-end gap-2"><button type="button" class="fm-x rounded-lg border px-4 py-2">Cancel</button>
    <button class="rounded-lg bg-[#FF7A00] px-4 py-2 text-white">${escapeHtml(submitText)}</button></div></form>`;
  document.body.appendChild(el);
  el.querySelector('.fm-x').onclick = () => el.remove();
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    [...fd].forEach(([k, x]) => { if (x instanceof File && !x.size) fd.delete(k); });
    fields.filter(f => f.type === 'checkbox').forEach(f => fd.set(f.name, e.target[f.name].checked));
    const v = Object.fromEntries([...fd].filter(([, x]) => !(x instanceof File)));
    try { await onSubmit(v, fd); el.remove(); } catch (err) { el.querySelector('.fm-err').textContent = err.message; }
  };
}
