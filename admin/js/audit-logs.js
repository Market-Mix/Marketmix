(function () {
  const state = { page: 1, limit: 20 };

  function queryString() {
    const query = new URLSearchParams({ page: String(state.page), limit: String(state.limit) });
    [['search', 'aSearch'], ['severity', 'aSev'], ['from', 'aFrom'], ['to', 'aTo']].forEach(([key, id]) => {
      if ($(id).value) query.set(key, $(id).value);
    });
    return query;
  }

  async function load() {
    try {
      const data = await adminApi('/audit-logs?' + queryString());
      const tones = { high: 'bg-red-100 text-red-700', medium: 'bg-amber-100 text-amber-700', low: 'bg-slate-100 text-slate-600' };
      $('aBody').innerHTML = data.logs.length ? data.logs.map(log => `
        <tr class="border-b">
          <td class="px-3 py-2 text-xs">${escapeHtml(fmtDate(log.createdAt))}</td>
          <td class="px-3 py-2"><span class="rounded-full px-2 py-1 text-xs ${tones[log.severity] || tones.low}">${escapeHtml(log.severity)}</span></td>
          <td class="px-3 py-2">${escapeHtml(log.actionLabel)}</td>
          <td class="px-3 py-2 text-sm">${escapeHtml(log.description)}</td>
          <td class="px-3 py-2 text-sm">${escapeHtml(log.actor?.name || 'System')}</td>
          <td class="px-3 py-2 text-xs">${escapeHtml(log.ip || '')}</td>
        </tr>`).join('') : '<tr><td colspan="6" class="p-6 text-center">No logs.</td></tr>';
      const pages = Math.max(1, Math.ceil(data.total / state.limit));
      $('aPager').innerHTML = `
        <button id="aPrev" class="rounded border px-3 py-1" ${state.page <= 1 ? 'disabled' : ''}>Prev</button>
        Page ${state.page}/${pages} (${data.total})
        <button id="aNext" class="rounded border px-3 py-1" ${state.page >= pages ? 'disabled' : ''}>Next</button>`;
      $('aPrev').onclick = () => { if (state.page > 1) { state.page--; load(); } };
      $('aNext').onclick = () => { if (state.page < pages) { state.page++; load(); } };
    } catch (error) {
      showToast(error.message, 'error');
    }
  }

  function initializeAuditLogsPage() {
    $('aGo').onclick = () => { state.page = 1; load(); };
    $('aCsv').onclick = () => downloadAdmin('/audit-logs/export?' + queryString(), 'audit-logs.csv')
      .catch(error => showToast(error.message, 'error'));
    $('refreshAuditLogsBtn').onclick = load;
    load();
  }

  window.initializeAuditLogsPage = initializeAuditLogsPage;
})();