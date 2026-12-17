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
        <button class="table-action-btn coupon-edit" data-id="${escapeHtml(coupon.id)}">Edit</button>
        <button class="table-action-btn coupon-toggle" data-id="${escapeHtml(coupon.id)}">Toggle</button>
        <button class="table-action-btn coupon-duplicate" data-id="${escapeHtml(coupon.id)}">Duplicate</button>
        <button class="table-action-btn coupon-delete text-red-600" data-id="${escapeHtml(coupon.id)}">Delete</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="9" class="p-6 text-center">No coupons found.</td></tr>';
  $('couponTableCount').textContent = `${coupons.length} coupons`;
  $('couponPagination').textContent = `Showing ${coupons.length} of ${couponsPromotionsData.coupons.length} coupons`;

  $('couponsTableBody').querySelectorAll('.coupon-edit').forEach(button => {
    button.onclick = () => couponForm(couponsPromotionsData.coupons.find(item => String(item.id) === button.dataset.id).raw);
  });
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
      <td class="px-4 py-3 space-x-2">
        <button class="table-action-btn promotion-edit" data-id="${escapeHtml(promotion.id)}">Edit</button>
        <button class="table-action-btn promo-toggle" data-id="${escapeHtml(promotion.id)}">Toggle</button>
        <button class="table-action-btn promo-del text-red-600" data-id="${escapeHtml(promotion.id)}">Delete</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="8" class="p-6 text-center">No promotions found.</td></tr>';
  $('promotionTableCount').textContent = `${promotions.length} promotions`;
  $('promotionsTableBody').querySelectorAll('.promotion-edit').forEach(button => {
    button.onclick = () => saveCampaign(couponsPromotionsData.promotions.find(item => String(item.id) === button.dataset.id));
  });
  $('promotionsTableBody').querySelectorAll('.promo-toggle').forEach(button => {
    button.onclick = () => adminApi(`/coupons/promotions/${encodeURIComponent(button.dataset.id)}/toggle`, { method: 'POST' }).then(refreshCoupons).catch(error => showToast(error.message, 'error'));
  });
  $('promotionsTableBody').querySelectorAll('.promo-del').forEach(button => {
    button.onclick = async () => {
      if (!(await mmConfirm('Delete this campaign?'))) return;
      try {
        await adminApi('/coupons/promotions/' + encodeURIComponent(button.dataset.id), { method: 'DELETE' });
        await refreshCoupons();
      } catch (error) {
        showToast(error.message, 'error');
      }
    };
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
  if (action === 'delete' && !(await mmConfirm({ title: 'Delete coupon', message: 'This cannot be undone.', confirmText: 'Delete' }))) return;
  try {
    if (action === 'delete') await adminApi('/coupons/' + encodeURIComponent(id), { method: 'DELETE' });
    else await adminApi(`/coupons/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
    await refreshCoupons();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function couponForm(coupon) {
  let meta;
  try {
    meta = await adminApi('/coupons/meta');
  } catch (error) {
    showToast(error.message, 'error');
    return;
  }
  formModal({
    title: coupon ? 'Edit coupon' : 'New coupon',
    values: coupon ? { ...coupon, startDate: dtl(coupon.startDate), endDate: dtl(coupon.endDate), status: coupon.adminStatus } : { status: 'draft', discountType: 'percentage' },
    fields: [
      { name: 'code', label: 'Code', required: true },
      { name: 'discountType', label: 'Type', type: 'select', options: [['percentage', 'Percentage'], ['fixed', 'Fixed amount'], ['free_shipping', 'Free shipping']] },
      { name: 'discountValue', label: 'Value', type: 'number', step: '0.01' },
      { name: 'maxDiscount', label: 'Max discount ₦ (percentage only)', type: 'number' },
      { name: 'minOrderAmount', label: 'Min order ₦', type: 'number' },
      { name: 'usageLimit', label: 'Total uses (0 = unlimited)', type: 'number' },
      { name: 'perUserLimit', label: 'Per-user limit (0 = unlimited)', type: 'number' },
      { name: 'startDate', label: 'Starts', type: 'datetime-local' },
      { name: 'endDate', label: 'Ends', type: 'datetime-local' },
      { name: 'status', label: 'Status', type: 'select', options: ['draft', 'active', 'disabled'] },
      { name: 'campaignId', label: 'Campaign', type: 'select', options: [['', 'None'], ...meta.campaigns.map(item => [item.id, item.name])] },
      { name: 'description', label: 'Description', type: 'textarea' }
    ],
    onSubmit: async values => {
      values.startDate = iso(values.startDate);
      values.endDate = iso(values.endDate);
      await adminApi(coupon ? '/coupons/' + coupon.id : '/coupons', { method: coupon ? 'PUT' : 'POST', body: values });
      refreshCoupons();
    }
  });
}

function saveCampaign(promotion) {
  const campaign = promotion?.raw;
  formModal({
    title: campaign ? 'Edit campaign' : 'New campaign',
    values: campaign ? { ...campaign, startDate: dtl(campaign.startDate), endDate: dtl(campaign.endDate), status: campaign.adminStatus } : { audience: 'all', status: 'draft' },
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'audience', label: 'Audience', type: 'select', options: [['all', 'Everyone'], ['new_buyers', 'New buyers'], ['returning_buyers', 'Returning buyers']] },
      { name: 'budget', label: 'Budget ₦ (0 = unlimited)', type: 'number' },
      { name: 'startDate', label: 'Starts', type: 'datetime-local' },
      { name: 'endDate', label: 'Ends', type: 'datetime-local' },
      { name: 'status', label: 'Status', type: 'select', options: ['draft', 'active', 'disabled'] }
    ],
    onSubmit: async values => {
      values.startDate = iso(values.startDate);
      values.endDate = iso(values.endDate);
      await adminApi(campaign ? `/coupons/promotions/${campaign.id}` : '/coupons/promotions', { method: campaign ? 'PUT' : 'POST', body: values });
      refreshCoupons();
    }
  });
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
  $('createCouponBtn').onclick = () => couponForm();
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
