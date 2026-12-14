(function () {
  const state = { page: 1 };
  let searchTimer;
  const priorityClasses = { low: 'status-low', medium: 'status-medium', high: 'status-high', urgent: 'status-urgent' };
  const statusClasses = { new: 'status-new', open: 'status-open', pending: 'status-pending', waiting: 'status-waiting', escalated: 'status-escalated', resolved: 'status-resolved', closed: 'status-closed' };

  async function list() {
    try {
      const query = new URLSearchParams({
        limit: '15',
        page: String(state.page),
        status: $('sStatus').value,
        search: $('sSearch').value.trim()
      });
      const [data, summary] = await Promise.all([
        adminApi('/support?' + query),
        adminApi('/support/summary')
      ]);
      $('sStats').innerHTML = [
        ['Open', summary.open], ['New', summary.newCount], ['Escalated', summary.escalated],
        ['Resolved today', summary.resolvedToday], ['Unassigned', summary.unassigned],
        ['Avg response (h)', summary.avgResponseHours ?? '—']
      ].map(([label, value]) => `
        <div class="rounded-xl bg-slate-50 p-3">
          <p class="text-xs text-slate-500">${label}</p>
          <p class="text-xl font-semibold">${escapeHtml(value ?? 0)}</p>
        </div>`).join('');
      $('sBody').innerHTML = data.tickets.length ? data.tickets.map(ticket => `
        <tr class="cursor-pointer border-b hover:bg-slate-50" data-ticket-id="${escapeHtml(ticket.id)}">
          <td class="px-3 py-2">${escapeHtml(ticket.displayId)}</td>
          <td class="px-3 py-2">${escapeHtml(ticket.subject)}</td>
          <td class="px-3 py-2">${escapeHtml(ticket.user?.name || '—')}</td>
          <td class="px-3 py-2"><span class="status-pill ${priorityClasses[ticket.priority] || ''}">${escapeHtml(ticket.priority)}</span></td>
          <td class="px-3 py-2"><span class="status-pill ${statusClasses[ticket.status] || ''}">${escapeHtml(ticket.status)}</span></td>
          <td class="px-3 py-2 text-xs">${escapeHtml(fmtDate(ticket.createdAt))}</td>
        </tr>`).join('') : '<tr><td colspan="6" class="p-6 text-center">No tickets.</td></tr>';
      $('sBody').querySelectorAll('[data-ticket-id]').forEach(row => {
        row.onclick = () => openTicket(row.dataset.ticketId);
      });
      const total = data.total ?? data.tickets.length;
      const pages = Math.max(1, Math.ceil(total / 15));
      $('sPager').innerHTML = `
        <button id="sPrev" class="rounded border px-3 py-1" ${state.page <= 1 ? 'disabled' : ''}>Prev</button>
        Page ${state.page}/${pages} (${total})
        <button id="sNext" class="rounded border px-3 py-1" ${state.page >= pages ? 'disabled' : ''}>Next</button>`;
      $('sPrev').onclick = () => { if (state.page > 1) { state.page--; list(); } };
      $('sNext').onclick = () => { if (state.page < pages) { state.page++; list(); } };
    } catch (error) {
      showToast(error.message, 'error');
    }
  }

  async function openTicket(id) {
    try {
      const data = await adminApi('/support/' + encodeURIComponent(id));
      const ticket = data.ticket;
      $('sDetail').innerHTML = `
        <div class="mt-4 rounded-xl border p-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="font-semibold">${escapeHtml(ticket.displayId)} — ${escapeHtml(ticket.subject)}</h3>
            <select id="tStatus" class="rounded-lg border px-3 py-2">
              ${['new', 'open', 'pending', 'waiting', 'escalated', 'resolved', 'closed'].map(status =>
                `<option value="${status}" ${status === ticket.status ? 'selected' : ''}>${status}</option>`).join('')}
            </select>
          </div>
          <div class="my-3 max-h-80 space-y-2 overflow-y-auto">
            ${(data.messages || []).map(message => `
              <div class="rounded p-2 ${message.internal ? 'bg-amber-50' : message.type === 'user' ? 'bg-indigo-50' : 'bg-slate-100'}">
                <b>${escapeHtml(message.sender)}</b>${message.internal ? ' (internal)' : ''}
                <p class="whitespace-pre-wrap text-sm">${escapeHtml(message.body)}</p>
              </div>`).join('')}
          </div>
          <textarea id="tReply" rows="3" class="w-full rounded-lg border p-2"></textarea>
          <label class="text-sm"><input type="checkbox" id="tInt"> Internal note</label>
          <button id="tSend" class="ml-3 rounded-lg bg-blue-600 px-4 py-2 text-white">Send</button>
        </div>`;
      $('tStatus').onchange = async event => {
        try {
          await adminApi('/support/' + encodeURIComponent(id), { method: 'PUT', body: { status: event.target.value } });
          showToast('Updated');
          await list();
          await openTicket(id);
        } catch (error) {
          showToast(error.message, 'error');
        }
      };
      $('tSend').onclick = async () => {
        try {
          await adminApi(`/support/${encodeURIComponent(id)}/reply`, {
            method: 'POST',
            body: { body: $('tReply').value, internal: $('tInt').checked }
          });
          await openTicket(id);
          await list();
        } catch (error) {
          showToast(error.message, 'error');
        }
      };
    } catch (error) {
      showToast(error.message, 'error');
    }
  }

  function initializeSupportCenterPage() {
    $('refreshSupportCenterBtn').onclick = list;
    $('sStatus').onchange = () => { state.page = 1; list(); };
    $('sSearch').oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { state.page = 1; list(); }, 350);
    };
    list();
  }

  window.openTicket = openTicket;
  window.initializeSupportCenterPage = initializeSupportCenterPage;
})();