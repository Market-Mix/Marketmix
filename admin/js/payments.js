(function () {
let paymentsData = [];
let gatewayData = [];
let activityData = [];
let payStats = {};
let finance = {};

const state = {
  selectedPayment: null,
  filters: {
    search: '',
    status: 'all',
    method: 'all',
    gateway: 'all',
    date: ''
  }
};
let initializedRoot = null;

function formatCurrency(value) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0
  }).format(value);
}

function getStatusClass(status) {
  return `status-${status.toLowerCase()}`;
}

function getStatusBadge(status) {
  const normalized = String(status || '').toLowerCase();
  const label = escapeHtml(status || 'Pending');
  return `<span class="status-pill ${normalized === 'paid' ? 'status-paid' : normalized === 'pending' ? 'status-pending' : normalized === 'failed' ? 'status-failed' : normalized === 'refunded' ? 'status-refunded' : 'status-cancelled'}">${label}</span>`;
}

function renderSummaryCards() {
  const cards = [
    { title: 'Total Payments', value: formatCurrency(payStats.total || 0), trend: 'All time', positive: true, accent: 'from-emerald-500 to-emerald-600' },
    { title: "Today's Payments", value: formatCurrency(payStats.today || 0), trend: 'Today', positive: true, accent: 'from-blue-500 to-blue-600' },
    { title: 'Pending Payments', value: String(payStats.pending || 0), trend: 'Pending', positive: false, accent: 'from-amber-500 to-amber-600' },
    { title: 'Failed Payments', value: String(payStats.failed || 0), trend: 'Failed', positive: false, accent: 'from-rose-500 to-rose-600' },
    { title: 'Refunded Payments', value: formatCurrency(payStats.refunded || 0), trend: 'Refunded', positive: true, accent: 'from-cyan-500 to-cyan-600' },
    { title: 'Payment Gateways', value: `${gatewayData.length} Active`, trend: 'Configured', positive: true, accent: 'from-violet-500 to-violet-600' }
  ];

  const container = document.getElementById('summaryCards');
  container.innerHTML = cards.map((card) => `
    <div class="metric-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div class="mb-4 flex items-center justify-between">
        <div class="rounded-xl bg-gradient-to-br ${card.accent} px-3 py-2 text-white shadow-sm">
          <i class="fa-solid ${card.title.includes('Gateways') ? 'fa-plug' : card.title.includes('Refunded') ? 'fa-rotate-left' : card.title.includes('Failed') ? 'fa-times-circle' : card.title.includes('Pending') ? 'fa-hourglass-half' : card.title.includes("Today's") ? 'fa-calendar-day' : 'fa-wallet'}"></i>
        </div>
        <span class="rounded-full ${card.positive ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-700'} px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide">${card.trend}</span>
      </div>
      <p class="text-sm text-slate-500">${card.title}</p>
      <p class="mt-2 text-2xl font-semibold text-slate-900">${card.value}</p>
    </div>
  `).join('');
}

function renderPayments() {
  const body = document.getElementById('paymentsTableBody');
  const filtered = getFilteredPayments();

  if (!filtered.length) {
    body.innerHTML = `
      <tr>
        <td colspan="10" class="px-4 py-16 text-center">
          <div class="mx-auto flex max-w-sm flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10">
            <i class="fas fa-search text-3xl text-slate-400"></i>
            <h3 class="mt-4 text-lg font-semibold text-slate-800">No payments found</h3>
            <p class="mt-2 text-sm text-slate-500">Try changing your filters or resetting the search.</p>
            <button id="resetFiltersBtn" class="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">Reset Filters</button>
          </div>
        </td>
      </tr>
    `;
    document.getElementById('resetFiltersBtn')?.addEventListener('click', () => {
      state.filters = { search: '', status: 'all', method: 'all', gateway: 'all', date: '' };
      document.getElementById('searchInput').value = '';
      document.getElementById('statusFilter').value = 'all';
      document.getElementById('methodFilter').value = 'all';
      document.getElementById('gatewayFilter').value = 'all';
      document.getElementById('dateRangeInput').value = '';
      renderPayments();
    });
    return;
  }

  body.innerHTML = filtered.map((payment) => `
    <tr class="table-row bg-white hover:bg-slate-50">
      <td class="px-4 py-3 text-sm font-medium text-slate-900">${escapeHtml(payment.displayId)}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${escapeHtml(payment.buyer)}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${escapeHtml(payment.seller)}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${escapeHtml(payment.orderId)}</td>
      <td class="px-4 py-3 text-sm font-semibold text-slate-900">${formatCurrency(payment.amount)}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${escapeHtml(payment.gateway)}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${escapeHtml(payment.method)}</td>
      <td class="px-4 py-3 text-sm">${getStatusBadge(payment.status)}</td>
      <td class="px-4 py-3 text-sm text-slate-600">${new Date(payment.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
      <td class="px-4 py-3 text-sm">
        <button class="view-btn rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 transition hover:bg-slate-50" data-id="${payment.id}">
          <i class="fas fa-eye mr-2"></i>View
        </button>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.view-btn').forEach((button) => {
    button.addEventListener('click', () => openPaymentModal(button.getAttribute('data-id')));
  });
}

function getFilteredPayments() {
  return paymentsData.filter((payment) => {
    const searchValue = state.filters.search.trim().toLowerCase();
    const matchesSearch = !searchValue || [payment.displayId, payment.id, payment.buyer, payment.seller, payment.orderId, payment.gateway].join(' ').toLowerCase().includes(searchValue);
    const matchesStatus = state.filters.status === 'all' || payment.status === state.filters.status;
    const matchesMethod = state.filters.method === 'all' || payment.method === state.filters.method;
    const matchesGateway = state.filters.gateway === 'all' || payment.gateway === state.filters.gateway;
    const matchesDate = !state.filters.date || payment.date === state.filters.date;

    return matchesSearch && matchesStatus && matchesMethod && matchesGateway && matchesDate;
  });
}

function renderGatewayCards() {
  const container = document.getElementById('gatewayCards');
  container.innerHTML = gatewayData.map((gateway) => `
    <div class="gateway-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="font-semibold text-slate-900">${escapeHtml(gateway.name)}</h3>
          <p class="text-sm text-slate-500">${escapeHtml(gateway.status)}</p>
        </div>
        <span class="health-dot ${gateway.health === 'good' ? 'health-good' : gateway.health === 'medium' ? 'health-medium' : 'health-poor'}"></span>
      </div>
      <div class="mt-4 grid gap-3 text-sm text-slate-600">
        <div class="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"><span>Success rate</span><strong class="text-slate-900">${escapeHtml(gateway.successRate)}</strong></div>
        <div class="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"><span>Today's transactions</span><strong class="text-slate-900">${escapeHtml(gateway.transactions)}</strong></div>
        <div class="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"><span>Processing time</span><strong class="text-slate-900">${escapeHtml(gateway.processingTime)}</strong></div>
      </div>
    </div>
  `).join('');
}

function renderFinanceSummary() {
  const container = document.getElementById('financeSummary');
  const refundRatio = finance.refundRatio == null ? '—' : `${finance.refundRatio}${typeof finance.refundRatio === 'number' ? '%' : ''}`;
  container.innerHTML = `
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div class="flex items-center justify-between">
        <p class="text-sm text-slate-500">Marketplace Revenue</p>
      </div>
      <p class="mt-2 text-2xl font-semibold text-slate-900">${formatCurrency(finance.revenue || 0)}</p>
    </div>
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div class="flex items-center justify-between">
        <p class="text-sm text-slate-500">Pending Settlements</p>
      </div>
      <p class="mt-2 text-2xl font-semibold text-slate-900">${formatCurrency(finance.pendingSettlements || 0)}</p>
    </div>
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div class="flex items-center justify-between">
        <p class="text-sm text-slate-500">Total Withdrawals</p>
      </div>
      <p class="mt-2 text-2xl font-semibold text-slate-900">${formatCurrency(finance.withdrawals || 0)}</p>
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="rounded-2xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Refund Ratio</p>
        <p class="mt-2 text-xl font-semibold text-slate-900">${refundRatio}</p>
      </div>
    </div>
  `;
}

function renderActivityTimeline() {
  const container = document.getElementById('activityTimeline');
  container.innerHTML = activityData.map((item) => `
    <div class="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div class="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600"><i class="fas ${item.icon}"></i></div>
      <div class="flex-1">
        <div class="flex items-center justify-between gap-3">
          <h3 class="text-sm font-semibold text-slate-900">${escapeHtml(item.title)}</h3>
          <span class="text-xs text-slate-500">${escapeHtml(item.time)}</span>
        </div>
        <p class="mt-1 text-sm text-slate-600">${escapeHtml(item.description)}</p>
      </div>
    </div>
  `).join('');
}

function renderSkeletons() {
  const summaryContainer = document.getElementById('summaryCards');
  summaryContainer.innerHTML = Array.from({ length: 6 }).map(() => `
    <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div class="mb-4 flex items-center justify-between">
        <div class="skeleton h-10 w-10"></div>
        <div class="skeleton h-7 w-16 rounded-full"></div>
      </div>
      <div class="skeleton h-4 w-24"></div>
      <div class="skeleton mt-3 h-8 w-28"></div>
    </div>
  `).join('');

  const tableBody = document.getElementById('paymentsTableBody');
  tableBody.innerHTML = Array.from({ length: 5 }).map(() => `
    <tr>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-5 w-24"></div></td>
    </tr>
  `).join('');
}

async function openPaymentModal(paymentId) {
  let payment;
  try { payment = await adminApi('/payments/' + paymentId); }
  catch (e) { return showToast(e.message, 'error'); }
  state.selectedPayment = payment;

  document.getElementById('modalTitle').textContent = `${payment.displayId} • ${payment.status}`;
  document.getElementById('modalOverview').innerHTML = `
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Transaction ID</span><strong>${escapeHtml(payment.displayId)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Order ID</span><strong>${escapeHtml(payment.orderId)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Payment Amount</span><strong>${formatCurrency(payment.amount)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Marketplace Fee</span><strong>${formatCurrency(payment.fee)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Seller Earnings</span><strong>${formatCurrency(payment.earnings)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Gateway</span><strong>${escapeHtml(payment.gateway)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Method</span><strong>${escapeHtml(payment.method)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Payment Reference</span><strong>${escapeHtml(payment.reference)}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Date</span><strong>${new Date(payment.date).toLocaleDateString()}</strong></div>
    <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2"><span>Status</span><strong>${getStatusBadge(payment.status)}</strong></div>
  `;
  document.getElementById('modalParties').innerHTML = `
    <div class="rounded-xl bg-white px-3 py-3"><p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Buyer</p><p class="mt-2 font-semibold text-slate-900">${escapeHtml(payment.buyerInfo.name)}</p><p class="text-sm text-slate-600">${escapeHtml(payment.buyerInfo.email)}</p><p class="text-sm text-slate-600">${escapeHtml(payment.buyerInfo.phone)}</p></div>
    <div class="rounded-xl bg-white px-3 py-3"><p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Seller</p><p class="mt-2 font-semibold text-slate-900">${escapeHtml(payment.sellerInfo.name)}</p><p class="text-sm text-slate-600">${escapeHtml(payment.sellerInfo.email)}</p><p class="text-sm text-slate-600">${escapeHtml(payment.sellerInfo.phone)}</p></div>
  `;

  const timelineLabels = ['Payment Created', 'Payment Authorized', 'Payment Captured', 'Order Confirmed', 'Settlement Pending', 'Settlement Completed'];
  const timelineSteps = payment.timeline || [];
  document.getElementById('modalTimeline').innerHTML = timelineLabels.map((label, index) => {
    const stateValue = timelineSteps[index] || 'pending';
    const dotClass = stateValue === 'complete' ? 'complete' : stateValue === 'active' ? 'active' : stateValue === 'failed' ? 'failed' : 'pending';
    const contentClass = stateValue === 'complete' ? 'text-slate-900' : stateValue === 'active' ? 'text-amber-700' : stateValue === 'failed' ? 'text-rose-700' : 'text-slate-500';
    const icon = stateValue === 'complete' ? '<i class="fas fa-check"></i>' : stateValue === 'active' ? '<i class="fas fa-spinner"></i>' : stateValue === 'failed' ? '<i class="fas fa-times"></i>' : '<i class="fas fa-clock"></i>';
    return `
      <div class="timeline-step">
        <div class="timeline-dot ${dotClass}">${stateValue === 'pending' ? '' : icon}</div>
        <div class="flex-1 rounded-xl bg-slate-50 px-3 py-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-semibold ${contentClass}">${label}</p>
            <span class="text-xs uppercase tracking-wide ${contentClass}">${stateValue}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('modalNotes').textContent = payment.notes;
  document.getElementById('paymentModal').classList.remove('hidden');
}

function closePaymentModal() {
  document.getElementById('paymentModal').classList.add('hidden');
}

function attachEvents() {
  document.getElementById('searchInput').addEventListener('input', (event) => {
    state.filters.search = event.target.value;
    renderPayments();
  });

  document.getElementById('statusFilter').addEventListener('change', (event) => {
    state.filters.status = event.target.value;
    renderPayments();
  });

  document.getElementById('methodFilter').addEventListener('change', (event) => {
    state.filters.method = event.target.value;
    renderPayments();
  });

  document.getElementById('gatewayFilter').addEventListener('change', (event) => {
    state.filters.gateway = event.target.value;
    renderPayments();
  });

  document.getElementById('dateRangeInput').addEventListener('change', (event) => {
    state.filters.date = event.target.value;
    renderPayments();
  });

  document.getElementById('refreshDataBtn').addEventListener('click', () => {
    renderSkeletons();
    loadPayments().then(() => {
      renderSummaryCards();
      renderPayments();
      renderGatewayCards();
      renderFinanceSummary();
      renderActivityTimeline();
    }).catch(e => showToast(e.message, 'error'));
  });

  document.getElementById('exportBtn').addEventListener('click', () => {
    const payload = getFilteredPayments().map((payment) => `${payment.id},${payment.buyer},${payment.status},${payment.amount}`).join('\n');
    const blob = new Blob([`Transaction ID,Buyer,Status,Amount\n${payload}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'payments-export.csv';
    link.click();
  });

  document.querySelectorAll('[data-close-modal]').forEach((element) => {
    element.addEventListener('click', closePaymentModal);
  });

  document.getElementById('printBtn').addEventListener('click', () => window.print());
  document.getElementById('receiptBtn').addEventListener('click', () => {
    const payment = state.selectedPayment;
    if (!payment) return;
    const blob = new Blob([`Receipt for ${payment.id}\nAmount: ${formatCurrency(payment.amount)}\nStatus: ${payment.status}`], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${payment.id}-receipt.txt`;
    link.click();
  });

  document.getElementById('toggleSidebar')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebarOverlay').classList.toggle('active');
  });

  document.getElementById('sidebarOverlay')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('active');
  });
}

function initializePaymentsPage() {
  const requiredElements = ['summaryCards', 'paymentsTableBody', 'gatewayCards', 'financeSummary', 'activityTimeline'];
  const hasRequiredElements = requiredElements.every((id) => document.getElementById(id));

  if (!hasRequiredElements) {
    setTimeout(initializePaymentsPage, 120);
    return;
  }

  const root = document.getElementById('summaryCards');
  if (initializedRoot === root) return;
  initializedRoot = root;
  renderSkeletons();
  attachEvents();
  loadPayments().then(() => {
    renderSummaryCards();
    renderPayments();
    renderGatewayCards();
    renderFinanceSummary();
    renderActivityTimeline();
  }).catch(e => showToast(e.message, 'error'));
}

async function loadPayments() {
  const [l, ov] = await Promise.all([adminApi('/payments?limit=100'), adminApi('/payments/overview')]);
  paymentsData = l.payments;
  payStats = l.stats;
  gatewayData = ov.gateways;
  finance = ov.finance;
  activityData = ov.activity.map(a => ({ ...a, time: new Date(a.time).toLocaleString() }));
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initializePaymentsPage);
} else {
  initializePaymentsPage();
}

window.initializePaymentsPage = initializePaymentsPage;
})();
