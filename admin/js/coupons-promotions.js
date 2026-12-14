const couponsPromotionsData = {
  summaryCards: [],
  coupons: [],
  promotions: [],
  activePromotions: [],
  endingSoon: [],
  upcomingCampaigns: [],
  bestCoupon: { title: '—', detail: '', metric: '—' },
  highestRedemption: { title: '—', detail: '', metric: '—' },
  totalSavings: '—'
};

function displayDate(value) {
  return value ? String(value).slice(0, 10) : '—';
}

async function loadCoupons() {
  const [summary, listing, promotionList, sidebar] = await Promise.all([
    adminApi('/coupons/summary'),
    adminApi('/coupons?limit=50'),
    adminApi('/coupons/promotions'),
    adminApi('/coupons/sidebar')
  ]);
  const badge = { badge: 'Live', badgeClass: 'bg-slate-100 text-slate-600' };
  couponsPromotionsData.summaryCards = [
    ['Active Coupons', summary.activeCoupons, 'fas fa-tag'],
    ['Scheduled Campaigns', summary.scheduledCampaigns, 'fas fa-calendar-days'],
    ['Expired Coupons', summary.expiredCoupons, 'fas fa-clock'],
    ['Redeemed Today', summary.redeemedToday, 'fas fa-gift'],
    ['Discounts Given', formatCurrency(summary.totalDiscounts), 'fas fa-dollar-sign'],
    ['Promo Revenue', formatCurrency(summary.promotionRevenue), 'fas fa-chart-line'],
    ['Redemption Rate', `${summary.redemptionRate}%`, 'fas fa-percent'],
    ['Top Campaign', summary.topCampaign || '—', 'fas fa-star']
  ].map(([title, value, icon]) => ({ title, value, icon, ...badge }));
  couponsPromotionsData.coupons = listing.coupons.map(coupon => ({
    id: coupon.id,
    code: coupon.code,
    campaign: coupon.campaignName || '—',
    type: coupon.discountType === 'percentage' ? 'Percentage'
      : coupon.discountType === 'fixed' ? 'Fixed Amount' : 'Free Shipping',
    value: coupon.discountType === 'percentage' ? `${coupon.discountValue}%`
      : coupon.discountType === 'fixed' ? formatCurrency(coupon.discountValue) : 'Free',
    usage: `${coupon.used}/${coupon.usageLimit || '∞'}`,
    start: displayDate(coupon.startDate),
    end: displayDate(coupon.endDate),
    status: (coupon.status || '').replace(/^./, c => c.toUpperCase()),
    seller: coupon.sellerName || '',
    raw: coupon
  }));
  couponsPromotionsData.promotions = promotionList.promotions.map(promotion => ({
    id: promotion.id,
    name: promotion.name,
    audience: promotion.audience,
    start: displayDate(promotion.startDate),
    end: displayDate(promotion.endDate),
    budget: formatCurrency(promotion.budget),
    performance: promotion.performance == null ? '—' : `${promotion.performance}%`,
    status: (promotion.status || '').replace(/^./, c => c.toUpperCase()),
    raw: promotion
  }));
  couponsPromotionsData.activePromotions = sidebar.activePromotions || [];
  couponsPromotionsData.endingSoon = (sidebar.endingSoon || []).map(item => ({ title: item.title, due: fmtDate(item.due) }));
  couponsPromotionsData.upcomingCampaigns = (sidebar.upcoming || []).map(item => ({ title: item.title, date: displayDate(item.date) }));
  couponsPromotionsData.bestCoupon = sidebar.bestCoupon
    ? { title: sidebar.bestCoupon.title, detail: sidebar.bestCoupon.detail, metric: formatCurrency(sidebar.bestCoupon.metric) }
    : { title: '—', detail: '', metric: '—' };
  couponsPromotionsData.highestRedemption = sidebar.highestRedemption
    ? { title: sidebar.highestRedemption.title, detail: sidebar.highestRedemption.detail, metric: `${sidebar.highestRedemption.metric} redemptions` }
    : { title: '—', detail: '', metric: '—' };
  couponsPromotionsData.totalSavings = formatCurrency(sidebar.totalSavings);
}

function renderCouponsSummaryCards() {
  $('summaryCards').innerHTML = couponsPromotionsData.summaryCards.map(card => `
    <div class="summary-card flex min-h-[170px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div class="flex items-center justify-between gap-3">
        <span class="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700"><i class="${card.icon}"></i></span>
        <span class="inline-flex rounded-full ${card.badgeClass} px-3 py-1 text-xs font-semibold uppercase">${card.badge}</span>
      </div>
      <div><p class="text-sm font-semibold uppercase tracking-wide text-slate-500">${escapeHtml(card.title)}</p>
        <p class="mt-4 break-words text-2xl font-semibold text-slate-900">${escapeHtml(card.value ?? '—')}</p></div>
    </div>`).join('');
}

function filteredCoupons() {
  const search = $('couponSearch').value.trim().toLowerCase();
  const code = $('couponCodeFilter').value.trim().toLowerCase();
  const campaign = $('campaignFilter').value.trim().toLowerCase();
  const type = $('couponTypeFilter').value;
  const status = $('statusFilter').value;
  const seller = $('sellerFilter').value;
  const from = $('dateStartFilter').value;
  const to = $('dateEndFilter').value;
  return couponsPromotionsData.coupons.filter(coupon => {
    if (search && !`${coupon.code} ${coupon.campaign}`.toLowerCase().includes(search)) return false;
    if (code && !coupon.code.toLowerCase().includes(code)) return false;
    if (campaign && !coupon.campaign.toLowerCase().includes(campaign)) return false;
    if (type !== 'all' && coupon.type !== type) return false;
    if (status !== 'all' && coupon.status !== status) return false;
    if (seller !== 'all' && coupon.seller !== seller) return false;
    if (from && coupon.start !== '—' && coupon.start < from) return false;
    if (to && coupon.end !== '—' && coupon.end > to) return false;
    return true;
  });
}

function renderCouponsTable() {
  const coupons = filteredCoupons();
  $('couponsTableBody').innerHTML = coupons.length ? coupons.map(coupon => `
    <tr>
      <td class="px-4 py-3 font-medium text-slate-900">${escapeHtml(coupon.code)}</td>
      <td class="px-4 py-3">${escapeHtml(coupon.campaign)}</td>
      <td class="px-4 py-3">${escapeHtml(coupon.type)}</td>
      <td class="px-4 py-3">${escapeHtml(coupon.value)}</td>
      <td class="px-4 py-3">${escapeHtml(coupon.usage)}</td>
      <td class="px-4 py-3">${escapeHtml(coupon.start)}</td>
      <td class="px-4 py-3">${escapeHtml(coupon.end)}</td>
      <td class="px-4 py-3"><span class="table-badge ${escapeHtml(coupon.status.toLowerCase())}">${escapeHtml(coupon.status)}</span></td>
      <td class="px-4 py-3 space-x-2">
        <button class="table-action-btn coupon-toggle" data-id="${escapeHtml(coupon.id)}">Toggle</button>
        <button class="table-action-btn coupon-duplicate" data-id="${escapeHtml(coupon.id)}">Duplicate</button>
        <button class="table-action-btn coupon-delete text-red-600" data-id="${escapeHtml(coupon.id)}">Delete</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="9" class="p-6 text-center">No coupons found.</td></tr>';
  $('couponTableCount').textContent = `${coupons.length} coupons`;
  $('couponPagination').textContent = `Showing ${coupons.length} of ${couponsPromotionsData.coupons.length} coupons`;

  $('couponsTableBody').querySelectorAll('.coupon-toggle').forEach(button => {
    button.onclick = () => couponAction(button.dataset.id, 'toggle');
  });
  $('couponsTableBody').querySelectorAll('.coupon-duplicate').forEach(button => {
    button.onclick = () => couponAction(button.dataset.id, 'duplicate');
  });
  $('couponsTableBody').querySelectorAll('.coupon-delete').forEach(button => {
    button.onclick = () => couponAction(button.dataset.id, 'delete');
  });
}

function renderPromotionsTable() {
  const promotions = couponsPromotionsData.promotions;
  $('promotionsTableBody').innerHTML = promotions.length ? promotions.map(promotion => `
    <tr>
      <td class="px-4 py-3 font-medium text-slate-900">${escapeHtml(promotion.name)}</td>
      <td class="px-4 py-3">${escapeHtml(promotion.audience)}</td>
      <td class="px-4 py-3">${escapeHtml(promotion.start)}</td>
      <td class="px-4 py-3">${escapeHtml(promotion.end)}</td>
      <td class="px-4 py-3">${escapeHtml(promotion.budget)}</td>
      <td class="px-4 py-3">${escapeHtml(promotion.performance)}</td>
      <td class="px-4 py-3"><span class="table-badge ${escapeHtml(promotion.status.toLowerCase())}">${escapeHtml(promotion.status)}</span></td>
      <td class="px-4 py-3"><button class="table-action-btn promotion-edit" data-id="${escapeHtml(promotion.id)}">Edit</button></td>
    </tr>`).join('') : '<tr><td colspan="8" class="p-6 text-center">No promotions found.</td></tr>';
  $('promotionTableCount').textContent = `${promotions.length} promotions`;
  $('promotionsTableBody').querySelectorAll('.promotion-edit').forEach(button => {
    button.onclick = () => saveCampaign(couponsPromotionsData.promotions.find(item => String(item.id) === button.dataset.id));
  });
}

function renderRightSidebar() {
  $('activePromotionsList').innerHTML = couponsPromotionsData.activePromotions.map(item => `
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p class="text-sm font-semibold text-slate-900">${escapeHtml(item.title)}</p>
      <p class="mt-1 text-sm text-slate-500">${escapeHtml(item.subtitle)}</p>
      <p class="mt-3 text-sm font-semibold text-slate-900">${escapeHtml(item.value)}</p>
    </div>`).join('') || '<p class="text-sm text-slate-500">No active promotions.</p>';
  $('endingSoonList').innerHTML = couponsPromotionsData.endingSoon.map(item => `
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p class="text-sm font-semibold text-slate-900">${escapeHtml(item.title)}</p>
      <p class="mt-1 text-sm text-slate-500">${escapeHtml(item.due)}</p>
    </div>`).join('') || '<p class="text-sm text-slate-500">No promotions ending soon.</p>';
  $('bestCouponCard').innerHTML = `<p class="font-semibold">${escapeHtml(couponsPromotionsData.bestCoupon.title)}</p>
    <p class="mt-2 text-sm text-slate-500">${escapeHtml(couponsPromotionsData.bestCoupon.detail)}</p>
    <p class="mt-3 text-2xl font-semibold">${escapeHtml(couponsPromotionsData.bestCoupon.metric)}</p>`;
  $('highestRedemptionCard').innerHTML = `<p class="font-semibold">${escapeHtml(couponsPromotionsData.highestRedemption.title)}</p>
    <p class="mt-2 text-sm text-slate-500">${escapeHtml(couponsPromotionsData.highestRedemption.detail)}</p>
    <p class="mt-3 text-2xl font-semibold">${escapeHtml(couponsPromotionsData.highestRedemption.metric)}</p>`;
  $('totalSavingsValue').textContent = couponsPromotionsData.totalSavings;
  $('upcomingCampaignsList').innerHTML = couponsPromotionsData.upcomingCampaigns.map(item => `
    <div class="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p class="text-sm text-slate-900">${escapeHtml(item.title)}</p>
      <span class="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">${escapeHtml(item.date)}</span>
    </div>`).join('') || '<p class="text-sm text-slate-500">No upcoming campaigns.</p>';
}

async function couponAction(id, action) {
  if (action === 'delete' && !confirm('Delete this coupon?')) return;
  try {
    if (action === 'delete') await adminApi('/coupons/' + encodeURIComponent(id), { method: 'DELETE' });
    else await adminApi(`/coupons/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
    await refreshCoupons();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function createCoupon() {
  const code = prompt('Code (3-30, A-Z 0-9 - _):');
  if (!code) return;
  const discountType = prompt('Type: percentage | fixed | free_shipping', 'percentage');
  if (!['percentage', 'fixed', 'free_shipping'].includes(discountType)) {
    showToast('Choose percentage, fixed, or free_shipping.', 'error');
    return;
  }
  const value = discountType !== 'free_shipping' ? prompt('Value:') : '0';
  if (value === null) return;
  const discountValue = Number(value);
  if (!Number.isFinite(discountValue) || discountValue < 0) {
    showToast('Enter a valid discount value.', 'error');
    return;
  }
  try {
    await adminApi('/coupons', {
      method: 'POST',
      body: { code, discountType, discountValue, status: 'active' }
    });
    await refreshCoupons();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function saveCampaign(promotion) {
  const name = prompt('Campaign name:', promotion?.raw.name || '');
  if (!name) return;
  const audience = prompt('Audience:', promotion?.raw.audience || 'all');
  if (!audience) return;
  const startDate = prompt('Start date (YYYY-MM-DD):', promotion?.raw.startDate || '');
  if (!startDate) return;
  const endDate = prompt('End date (YYYY-MM-DD):', promotion?.raw.endDate || '');
  if (!endDate) return;
  const budgetValue = prompt('Budget:', String(promotion?.raw.budget ?? '0'));
  if (budgetValue === null) return;
  const budget = Number(budgetValue);
  if (!Number.isFinite(budget) || budget < 0) {
    showToast('Enter a valid campaign budget.', 'error');
    return;
  }
  const status = prompt('Status: active | scheduled | draft', promotion?.raw.status || 'active');
  if (status === null) return;
  if (!['active', 'scheduled', 'draft'].includes(status)) {
    showToast('Choose active, scheduled, or draft.', 'error');
    return;
  }
  try {
    await adminApi(promotion ? `/coupons/promotions/${encodeURIComponent(promotion.id)}` : '/coupons/promotions', {
      method: promotion ? 'PUT' : 'POST',
      body: { name, audience, startDate, endDate, budget, status }
    });
    await refreshCoupons();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function refreshCoupons() {
  try {
    await loadCoupons();
    renderCouponsSummaryCards();
    renderCouponsTable();
    renderPromotionsTable();
    renderRightSidebar();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function initializeCouponsPromotionsPage() {
  const filterIds = ['couponSearch', 'couponCodeFilter', 'campaignFilter', 'couponTypeFilter', 'statusFilter', 'sellerFilter', 'dateStartFilter', 'dateEndFilter'];
  filterIds.forEach(id => {
    const element = $(id);
    element.oninput = renderCouponsTable;
    element.onchange = renderCouponsTable;
  });
  $('refreshCouponsBtn').onclick = refreshCoupons;
  $('createCouponBtn').onclick = createCoupon;
  $('createCampaignBtn').onclick = () => saveCampaign(null);
  $('resetCouponFilters').onclick = () => {
    filterIds.forEach(id => { $(id).value = id === 'couponTypeFilter' || id === 'statusFilter' || id === 'sellerFilter' ? 'all' : ''; });
    renderCouponsTable();
  };
  $('exportCouponsBtn').onclick = () => {
    const csv = [
      ['Code', 'Campaign', 'Type', 'Value', 'Usage', 'Start', 'End', 'Status'],
      ...filteredCoupons().map(item => [item.code, item.campaign, item.type, item.value, item.usage, item.start, item.end, item.status])
    ].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'coupons.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };
  await refreshCoupons();
}

window.initializeCouponsPromotionsPage = initializeCouponsPromotionsPage;
