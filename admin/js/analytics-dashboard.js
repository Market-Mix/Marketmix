let range = '30d';
let charts = [];
const analyticsData = {
  kpis: [], topCategories: [], topProducts: [], activityFeed: [], reports: [], insights: [],
  series: {}, catRaw: [], channels: []
};

async function loadAnalytics(refresh) {
  const data = await adminApi(`/analytics?range=${encodeURIComponent(range)}${refresh ? '&refresh=1' : ''}`);
  analyticsData.payload = data;
  const kpis = data.kpis;
  const money = value => formatCurrency(value);
  analyticsData.kpis = [
    { title: 'Revenue', value: money(kpis.revenue.value), badge: kpis.revenue.change == null ? '' : `${kpis.revenue.change}%`, badgeClass: kpis.revenue.change < 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600' },
    { title: 'Orders', value: kpis.orders.value },
    { title: 'Buyers', value: kpis.buyers.total },
    { title: 'Active Sellers', value: kpis.sellers.active },
    { title: 'Refund Rate', value: `${kpis.refundRate.value}%` },
    { title: 'Withdrawals', value: money(kpis.withdrawals.value) },
    { title: 'Repeat-buyer rate', value: `${kpis.conversion.value}%` },
    { title: 'Marketplace Health', value: `${kpis.health.value}%`, indicator: true }
  ];
  analyticsData.topCategories = (data.categories || []).map(category => ({
    category: category.category,
    orders: category.orders,
    revenue: money(category.revenue),
    growth: category.growth == null ? '—' : `${category.growth}%`,
    conversion: `${category.share}% share`
  }));
  analyticsData.topProducts = (data.products || []).map(product => ({
    product: product.name,
    seller: product.seller,
    orders: product.orders,
    revenue: money(product.revenue),
    rating: product.rating ?? '—'
  }));
  analyticsData.activityFeed = (data.activity || []).map(activity => `${activity.text} • ${fmtDate(activity.at)}`);
  analyticsData.insights = data.insights || [];
  analyticsData.series = data.series || {};
  analyticsData.catRaw = data.categories || [];
  analyticsData.channels = data.channels || [];
  return data;
}

function renderAnalyticsSummaryCards() {
  $('summaryCards').innerHTML = analyticsData.kpis.map(kpi => `
    <div class="summary-card flex min-h-[190px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <p class="break-words text-sm font-semibold uppercase tracking-wide text-slate-500">${escapeHtml(kpi.title)}</p>
          <p class="mt-3 break-words text-3xl font-semibold text-slate-900">${escapeHtml(kpi.value ?? '—')}</p>
        </div>
        ${kpi.indicator ? '<span class="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-600">Healthy</span>' : kpi.badge ? `<span class="rounded-full ${kpi.badgeClass} px-3 py-1 text-sm font-semibold">${escapeHtml(kpi.badge)}</span>` : ''}
      </div>
    </div>`).join('');
}

function renderTopCategoriesTable() {
  $('topCategoriesTable').innerHTML = analyticsData.topCategories.map(item => `
    <tr>
      <td class="px-4 py-3 font-medium text-slate-900">${escapeHtml(item.category)}</td>
      <td class="px-4 py-3">${escapeHtml(item.orders)}</td>
      <td class="px-4 py-3">${escapeHtml(item.revenue)}</td>
      <td class="px-4 py-3">${escapeHtml(item.growth)}</td>
      <td class="px-4 py-3">${escapeHtml(item.conversion)}</td>
    </tr>`).join('') || '<tr><td colspan="5" class="p-4">No category data.</td></tr>';
}

function renderTopProductsTable() {
  $('topProductsTable').innerHTML = analyticsData.topProducts.map(item => `
    <tr>
      <td class="px-4 py-3 font-medium text-slate-900">${escapeHtml(item.product)}</td>
      <td class="px-4 py-3">${escapeHtml(item.seller)}</td>
      <td class="px-4 py-3">${escapeHtml(item.orders)}</td>
      <td class="px-4 py-3">${escapeHtml(item.revenue)}</td>
      <td class="px-4 py-3">${escapeHtml(item.rating)}</td>
    </tr>`).join('') || '<tr><td colspan="5" class="p-4">No product data.</td></tr>';
}

function renderActivityFeed() {
  $('activityFeed').innerHTML = analyticsData.activityFeed.map(item => `
    <div class="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"><p class="text-sm text-slate-700">${escapeHtml(item)}</p></div>
  `).join('') || '<p class="text-sm text-slate-500">No recent activity.</p>';
}

const reportTypes = [
  ['Revenue Report', 'revenue'], ['Orders Report', 'orders'], ['Seller Report', 'sellers'],
  ['Buyer Report', 'buyers'], ['Refund Report', 'refunds'], ['Payments Report', 'payments'],
  ['Products Report', 'products']
];

function renderReportsPanel() {
  $('reportsPanel').innerHTML = reportTypes.map(([title, type]) => `
    <div class="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p class="text-sm font-semibold text-slate-900">${title}</p>
      <button class="export-report-btn rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700" data-type="${type}">Export CSV</button>
    </div>`).join('');
  $('reportsPanel').querySelectorAll('.export-report-btn').forEach(button => {
    button.onclick = () => exportReport(button.dataset.type);
  });
}

function renderAiInsights() {
  $('aiInsights').innerHTML = analyticsData.insights.map(item => `
    <div class="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4"><p class="text-sm text-slate-700">${escapeHtml(item)}</p></div>
  `).join('') || '<p class="text-sm text-slate-500">No insights available.</p>';
}

function getChannelData() {
  if (Array.isArray(analyticsData.channels)) {
    return {
      labels: analyticsData.channels.map(item => typeof item === 'object' ? item.channel || item.name || '' : String(item)),
      values: analyticsData.channels.map(item => typeof item === 'object' ? item.visits ?? item.value ?? item.count ?? 0 : 0)
    };
  }
  return {
    labels: Object.keys(analyticsData.channels),
    values: Object.values(analyticsData.channels)
  };
}

function initAnalyticsCharts() {
  charts.forEach(chart => chart.destroy());
  charts = [];
  if (!window.Chart) {
    showToast('Chart library is not available.', 'error');
    return;
  }
  const series = analyticsData.series;
  const categoryColors = ['#2563EB', '#6366F1', '#14B8A6', '#F97316', '#EC4899', '#8B5CF6', '#22C55E', '#EAB308'];
  const channelData = getChannelData();
  const addChart = (id, type, labels, label, values, colors, extraOptions = {}) => {
    const canvas = $(id);
    if (!canvas || !values?.length) return;
    charts.push(new Chart(canvas, {
      type,
      data: {
        labels,
        datasets: [{
          label,
          data: values,
          borderColor: colors[0],
          backgroundColor: type === 'line' ? `${colors[0]}30` : colors,
          fill: type === 'line',
          tension: 0.35,
          borderRadius: type === 'bar' ? 8 : undefined
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: type === 'doughnut', position: 'bottom' } },
        ...extraOptions
      }
    }));
  };
  addChart('revenueChart', 'line', series.labels || [], 'Revenue', series.revenue || [], ['#2563EB']);
  addChart('ordersChart', 'bar', series.labels || [], 'Orders', series.orders || [], ['#2563EB']);
  addChart('categoryChart', 'doughnut', analyticsData.catRaw.map(item => item.category), 'Revenue',
    analyticsData.catRaw.map(item => item.revenue), categoryColors);
  addChart('customerGrowthChart', 'line', series.labels || [], 'Buyers', series.buyers || [], ['#22C55E']);
  addChart('sellerPerformanceChart', 'line', series.labels || [], 'Sellers', series.sellers || [], ['#F59E0B']);
  addChart('trafficSourcesChart', 'doughnut', channelData.labels, 'Traffic', channelData.values, categoryColors);
}

function setAnalyticsMetrics(data) {
  const format = (value, kind) => {
    if (value == null) return '—';
    if (kind === 'money') return formatCurrency(value);
    if (kind === 'percent' && typeof value === 'number') return `${value}%`;
    return String(value);
  };
  const metrics = [
    ['analyticsNewBuyers', data.customers?.newBuyers],
    ['analyticsReturningBuyers', data.customers?.returningBuyers],
    ['analyticsRetentionRate', data.customers?.retentionRate, 'percent'],
    ['analyticsCustomerLifetimeValue', data.customers?.clv, 'money'],
    ['analyticsNewSellers', data.sellerStats?.newSellers],
    ['analyticsActiveSellers', data.sellerStats?.active],
    ['analyticsKycApprovalRate', data.sellerStats?.kycApprovalRate, 'percent'],
    ['analyticsSellerPerformance', data.sellerStats?.performanceScore],
    ['analyticsTotalProducts', data.productStats?.total],
    ['analyticsOutOfStock', data.productStats?.outOfStock],
    ['analyticsLowStock', data.productStats?.lowStock],
    ['analyticsPendingApprovals', data.productStats?.pendingApprovals],
    ['analyticsGrossRevenue', data.financial?.grossRevenue, 'money'],
    ['analyticsNetRevenue', data.financial?.netRevenue, 'money'],
    ['analyticsPlatformCommission', data.financial?.platformCommission, 'money'],
    ['analyticsRefundAmount', data.financial?.refundAmount, 'money'],
    ['analyticsWithdrawalAmount', data.financial?.withdrawalAmount, 'money'],
    ['analyticsTaxesCollected', data.financial?.taxesCollected, 'money'],
    ['analyticsAvgDeliveryTime', data.operational?.avgDeliveryTime],
    ['analyticsAvgRefundTime', data.operational?.avgRefundTime],
    ['analyticsAvgSupportResponse', data.operational?.avgSupportResponse],
    ['analyticsOrderSuccess', data.operational?.orderSuccess, 'percent'],
    ['analyticsPaymentSuccess', data.operational?.paymentSuccess, 'percent'],
    ['analyticsFailedTransactions', data.operational?.failedTransactions, 'percent']
  ];
  metrics.forEach(([id, value, kind]) => { $(id).textContent = format(value, kind); });
  const channelRows = Array.isArray(data.channels) ? data.channels : [];
  const visits = channelRows.map(item => Number(item.visits ?? item.value ?? item.count)).filter(Number.isFinite);
  const totalVisits = visits.reduce((sum, value) => sum + value, 0);
  $('analyticsActiveVisitors').textContent = totalVisits ? totalVisits.toLocaleString() : '—';
  const topChannel = channelRows[0];
  $('analyticsTrafficSources').textContent = topChannel
    ? `${topChannel.channel || topChannel.name || '—'}${totalVisits && visits[0] != null ? ` ${Math.round(visits[0] / totalVisits * 100)}%` : ''}`
    : '—';
}

async function exportReport(type) {
  try {
    const data = await adminApi(`/analytics/reports/${encodeURIComponent(type)}?range=${encodeURIComponent(range)}`);
    const csv = [data.columns, ...data.rows]
      .map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `${type}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function initializeAnalyticsDashboardPage(skipLoad) {
  let data;
  try {
    if (!skipLoad) data = await loadAnalytics();
    renderAnalyticsSummaryCards();
    renderTopCategoriesTable();
    renderTopProductsTable();
    renderActivityFeed();
    renderReportsPanel();
    renderAiInsights();
    setAnalyticsMetrics(data || analyticsData.payload || {});
    initAnalyticsCharts();
    $('refreshAnalyticsBtn').onclick = async () => {
      try { await loadAnalytics(true); await initializeAnalyticsDashboardPage(true); }
      catch (error) { showToast(error.message, 'error'); }
    };
    $('dateRangeBtn').onclick = async () => {
      const selected = await mmPrompt({
        title: 'Date range',
        value: range,
        options: [['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['12m', 'Last 12 months']]
      });
      if (!selected) return;
      if (!['7d', '30d', '90d', '12m'].includes(selected)) {
        showToast('Choose 7d, 30d, 90d, or 12m.', 'error');
        return;
      }
      range = selected;
      try { await loadAnalytics(); await initializeAnalyticsDashboardPage(true); }
      catch (error) { showToast(error.message, 'error'); }
    };
    $('exportReportBtn').onclick = () => exportReport('revenue');
    $('comparePeriodsBtn').onclick = () => showToast('Compare periods is not available yet.', 'error');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

window.initializeAnalyticsDashboardPage = initializeAnalyticsDashboardPage;
