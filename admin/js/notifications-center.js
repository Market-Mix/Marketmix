(function () {
  const state = {
    page: 1,
    perPage: 5,
    filters: { search: '', status: 'all', type: 'all', audience: 'all', date: '' }
  };
  let rows = [];
  let total = 0;
  let stats = {};
  let latestLoad = 0;

  function renderSummaryCards() {
    const cards = [
      ['Total Notifications', stats.total, 'fa-bell'],
      ['Unread Notifications', stats.unread, 'fa-envelope'],
      ['System Alerts', stats.systemAlerts, 'fa-server'],
      ['User Notifications', stats.userNotifications, 'fa-user'],
      ['Seller Notifications', stats.sellerNotifications, 'fa-store'],
      ['Scheduled Notifications', stats.scheduled, 'fa-calendar']
    ];
    const container = $('summaryCards');
    if (!container) return;
    container.innerHTML = cards.map(([title, value, icon]) => `
      <div class="metric-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div class="mb-3 flex items-center justify-between">
          <div class="rounded-xl bg-slate-100 px-3 py-2 text-slate-700"><i class="fa-solid ${icon}"></i></div>
          <span class="rounded-full bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600">${title}</span>
        </div>
        <p class="text-sm text-slate-500">${title}</p>
        <p class="mt-2 text-2xl font-semibold text-slate-900">${value ?? 0}</p>
      </div>
    `).join('');
  }

  function renderPagination(count) {
    const container = $('pagination');
    if (!container) return;
    const pages = Math.max(1, Math.ceil(count / state.perPage));
    container.innerHTML = `
      <button id="notifPrev" class="rounded border px-3 py-1" ${state.page <= 1 ? 'disabled' : ''}>Previous</button>
      <span>Page ${state.page} of ${pages} (${count})</span>
      <button id="notifNext" class="rounded border px-3 py-1" ${state.page >= pages ? 'disabled' : ''}>Next</button>`;
    $('notifPrev').onclick = () => { if (state.page > 1) { state.page--; load(); } };
    $('notifNext').onclick = () => { if (state.page < pages) { state.page++; load(); } };
  }

  function renderNotificationsTable() {
    const body = $('notificationsTableBody');
    if (!body) return;
    body.innerHTML = rows.length ? rows.map(n => `
      <tr>
        <td class="px-4 py-3 font-medium text-slate-900">${escapeHtml(n.displayId || '')}</td>
        <td class="px-4 py-3">${escapeHtml(n.title || '')}</td>
        <td class="px-4 py-3">${escapeHtml(n.audience || '')}</td>
        <td class="px-4 py-3">${escapeHtml(n.type || '')}</td>
        <td class="px-4 py-3"><span class="rounded-full bg-slate-100 px-2 py-1 text-xs">${escapeHtml(n.priority || '—')}</span></td>
        <td class="px-4 py-3">${escapeHtml((n.status || '').replace(/^./, c => c.toUpperCase()))}</td>
        <td class="px-4 py-3">${escapeHtml(n.sentDate ? new Date(n.sentDate).toLocaleDateString() : '—')}</td>
        <td class="px-4 py-3">
          <div class="flex gap-2">
            <button class="view-btn rounded-lg border px-3 py-2" data-id="${escapeHtml(n.id)}">View</button>
            <button class="delete-btn rounded-lg border px-3 py-2 text-red-600" data-id="${escapeHtml(n.id)}">Delete</button>
          </div>
        </td>
      </tr>`).join('') : '<tr><td colspan="8" class="p-6 text-center">No notifications.</td></tr>';

    $('notificationsCount').textContent = `${total} notifications`;
    renderPagination(total);
    body.querySelectorAll('.view-btn').forEach(button => {
      button.onclick = () => openNotificationDetails(button.dataset.id);
    });
    body.querySelectorAll('.delete-btn').forEach(button => {
      button.onclick = () => deleteNotification(button.dataset.id);
    });
  }

  function openNotificationDetails(id) {
    const n = rows.find(item => String(item.id) === String(id));
    if (!n) return;
    $('notificationDetails').innerHTML = `
      <h4 class="text-lg font-semibold text-slate-900">${escapeHtml(n.title || '')}</h4>
      <p class="mt-1 text-sm text-slate-500">${escapeHtml(n.type || '')} • ${escapeHtml(n.audience || '')} • ${escapeHtml(n.status || '')}</p>
      <div class="mt-4"><strong>Full Message</strong><p class="mt-1 whitespace-pre-wrap text-sm text-slate-700">${escapeHtml(n.message || '')}</p></div>
      <div class="mt-3 rounded-xl border bg-slate-50 p-3">
        <h5 class="font-semibold">Delivery Statistics</h5>
        <div class="mt-2 grid gap-2">
          <div>Total Recipients: <strong>${n.recipients ?? 0}</strong></div>
          <div>Delivered: <strong>${n.delivered ?? 0}</strong></div>
          <div>Opened: <strong>${n.opened ?? 0}</strong></div>
          <div>Clicked: <strong>—</strong></div>
          <div>Failed: <strong>${n.failed ?? 0}</strong></div>
        </div>
      </div>`;
  }

  async function load() {
    const requestId = ++latestLoad;
    const f = state.filters;
    const q = new URLSearchParams({ page: String(state.page), limit: String(state.perPage) });
    if (f.search) q.set('search', f.search);
    if (f.date) q.set('date', f.date);
    ['status', 'type', 'audience'].forEach(key => {
      if (f[key] !== 'all') q.set(key, f[key]);
    });
    try {
      const [data, summary] = await Promise.all([
        adminApi('/notifications?' + q),
        adminApi('/notifications/stats')
      ]);
      if (requestId !== latestLoad) return;
      rows = data.notifications || [];
      total = data.total || 0;
      stats = summary || {};
      renderSummaryCards();
      renderNotificationsTable();
      updateSidebarAnalytics();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }

  async function deleteNotification(id) {
    if (!(await mmConfirm({ title: 'Delete notification', message: 'This cannot be undone.', confirmText: 'Delete' }))) return;
    try {
      await adminApi('/notifications/' + encodeURIComponent(id), { method: 'DELETE' });
      await load();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }

  async function submit(action) {
    const audience = $('notifAudience').value.toLowerCase();
    const body = {
      title: $('notifTitle').value,
      subject: $('notifSubject').value,
      message: $('notifMessage').value,
      channel: $('notifType').value.toLowerCase(),
      audience,
      action
    };
    if (audience === 'individual') {
      body.target_email = await mmPrompt({ title: 'Send to one user', type: 'email', placeholder: 'user@example.com' });
      if (!body.target_email) return;
    }
    if (action === 'schedule') {
      const date = $('scheduleDate').value;
      const time = $('scheduleTime').value;
      if (!date || !time) {
        showToast('Choose a schedule date and time.', 'error');
        return;
      }
      const scheduledFor = new Date(`${date}T${time}`);
      if (Number.isNaN(scheduledFor.getTime())) {
        showToast('The schedule date or time is invalid.', 'error');
        return;
      }
      body.scheduled_for = scheduledFor.toISOString();
    }
    const file = $('notifBannerInput').files[0];
    if (file) {
      const fd = new FormData();
      fd.append('file', file);
      try {
        body.banner_url = (await adminApi('/notifications/banner-upload', { method: 'POST', body: fd })).url;
      } catch (e) {
        return showToast(e.message, 'error');
      }
    }
    try {
      await adminApi('/notifications', { method: 'POST', body });
      showToast(action === 'draft' ? 'Draft saved' : action === 'send' ? 'Sending' : 'Scheduled');
      await load();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }

  function updateSidebarAnalytics() {
    $('todayCount').textContent = stats.today ?? 0;
    $('deliveryRate').textContent = stats.deliveryRate == null ? '—' : `${stats.deliveryRate}%`;
    $('openRate').textContent = stats.openRate == null ? '—' : `${stats.openRate}%`;
    $('clickRate').textContent = '—';
  }

  function wireFilters() {
    const controls = [
      ['searchNotification', 'search', 'input'],
      ['statusFilter', 'status', 'change'],
      ['typeFilter', 'type', 'change'],
      ['audienceFilter', 'audience', 'change'],
      ['notifDateInput', 'date', 'change']
    ];
    let searchTimer;
    controls.forEach(([id, key, event]) => {
      $(id).addEventListener(event, e => {
        state.filters[key] = e.target.value;
        state.page = 1;
        if (key === 'search') {
          clearTimeout(searchTimer);
          searchTimer = setTimeout(load, 350);
        } else {
          load();
        }
      });
    });
    $('resetNotifFiltersBtn').onclick = () => {
      state.filters = { search: '', status: 'all', type: 'all', audience: 'all', date: '' };
      state.page = 1;
      $('searchNotification').value = '';
      $('statusFilter').value = 'all';
      $('typeFilter').value = 'all';
      $('audienceFilter').value = 'all';
      $('notifDateInput').value = '';
      load();
    };
  }

  function initializeNotificationsPage() {
    wireFilters();
    $('refreshNotifBtn').onclick = load;
    $('createNotifBtn').onclick = () => $('notifTitle').focus();
    $('saveDraftBtn').onclick = () => submit('draft');
    $('sendNowBtn').onclick = () => submit('send');
    $('scheduleBtn').onclick = () => submit('schedule');
    $('previewBtn').onclick = () => mmToast($('notifMessage').value, 'info', { title: $('notifTitle').value || 'Preview', duration: 12000 });
    $('exportNotifBtn').onclick = () => {
      const csv = [
        ['ID', 'Title', 'Audience', 'Type', 'Status', 'Sent Date'],
        ...rows.map(n => [n.displayId, n.title, n.audience, n.type, n.status, n.sentDate])
      ].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      link.download = 'notifications.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    };
    load();
  }

  window.initializeNotificationsPage = initializeNotificationsPage;
})();
