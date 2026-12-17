const cmsData = { pages: [], sections: [], banners: [], activity: [], summary: {} };
let blogPosts = [];

async function loadCms() {
  const [summary, pages, sections, banners, activity] = await Promise.all(
    ['/cms/summary', '/cms/pages', '/cms/sections', '/cms/banners', '/cms/activity'].map(path => adminApi(path))
  );
  cmsData.summary = summary;
  cmsData.pages = pages.pages.map(page => ({
    id: page.id,
    name: page.title,
    category: page.category,
    status: (page.status || '').replace(/^./, c => c.toUpperCase()),
    updated: (page.updatedAt || '').slice(0, 10),
    by: page.updatedBy || '',
    visibility: page.visibility || '',
    raw: page
  }));
  cmsData.sections = sections.sections;
  cmsData.banners = banners.banners.map(banner => ({
    id: banner.id,
    title: banner.title,
    location: banner.location,
    schedule: `${String(banner.startsAt || 'now').slice(0, 10)} → ${String(banner.endsAt || 'always').slice(0, 10)}`,
    status: banner.status,
    raw: banner
  }));
  cmsData.activity = activity.activity.map(item => `${item.text} • ${fmtDate(item.at)}`);
}

function renderCmsSummaryCards() {
  const summary = cmsData.summary;
  const cards = [
    ['Published Pages', summary.published, 'fa-file-alt'],
    ['Draft Pages', summary.drafts, 'fa-pencil-alt'],
    ['Homepage Sections', summary.sections, 'fa-th-large'],
    ['Active Banners', summary.activeBanners, 'fa-image'],
    ['Last Updated', summary.lastUpdated ? String(summary.lastUpdated).slice(0, 10) : '—', 'fa-clock']
  ];
  $('summaryCards').innerHTML = cards.map(([title, value, icon]) => `
    <div class="metric-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div class="mb-3 flex items-center justify-between">
        <div class="rounded-xl bg-slate-100 px-3 py-2 text-slate-700"><i class="fa-solid ${icon}"></i></div>
        <span class="rounded-full bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600">${title}</span>
      </div>
      <p class="text-sm text-slate-500">${title}</p>
      <p class="mt-2 text-2xl font-semibold text-slate-900">${escapeHtml(value ?? '—')}</p>
    </div>`).join('');
}

function renderPagesTable() {
  const body = $('pagesTableBody');
  body.innerHTML = cmsData.pages.length ? cmsData.pages.map(page => `
    <tr>
      <td class="px-4 py-3 font-medium text-slate-900">${escapeHtml(page.name)}</td>
      <td class="px-4 py-3">${escapeHtml(page.category || '')}</td>
      <td class="px-4 py-3"><span class="rounded-full bg-slate-100 px-2 py-1 text-xs">${escapeHtml(page.status)}</span></td>
      <td class="px-4 py-3">${escapeHtml(page.updated)}</td>
      <td class="px-4 py-3">${escapeHtml(page.by)}</td>
      <td class="px-4 py-3">${escapeHtml(page.visibility)}</td>
      <td class="px-4 py-3">
        <div class="flex gap-2">
          <button class="view-page-btn rounded-lg border px-3 py-1" data-id="${escapeHtml(page.id)}">View</button>
          <button class="edit-page-btn rounded-lg border px-3 py-1" data-id="${escapeHtml(page.id)}">Edit</button>
          <button class="delete-page-btn rounded-lg border px-3 py-1 text-red-600" data-id="${escapeHtml(page.id)}">Delete</button>
        </div>
      </td>
    </tr>`).join('') : '<tr><td colspan="7" class="p-6 text-center">No pages.</td></tr>';

  body.querySelectorAll('.edit-page-btn').forEach(button => {
    button.onclick = () => openEditorById(button.dataset.id);
  });
  body.querySelectorAll('.view-page-btn').forEach(button => {
    button.onclick = () => {
      const page = cmsData.pages.find(item => String(item.id) === button.dataset.id);
      if (page) openPreview(`Page: ${page.name}`, renderPagePreviewHtml(page.name));
    };
  });
  body.querySelectorAll('.delete-page-btn').forEach(button => {
    button.onclick = async () => {
    if (!(await mmConfirm({ title: 'Delete page', message: 'This removes it from the site.', confirmText: 'Delete' }))) return;
      try {
        await adminApi('/cms/pages/' + encodeURIComponent(button.dataset.id), { method: 'DELETE' });
        await loadCms();
        await initializeWebsiteCMSPage(true);
      } catch (error) {
        showToast(error.message, 'error');
      }
    };
  });
}

function renderHomepageSections() {
  const container = $('sectionsList');
  container.innerHTML = cmsData.sections.map((section, index) => `
    <div class="flex items-center justify-between rounded-lg border p-3">
      <p class="font-semibold">${escapeHtml(section.label)}</p>
      <div class="flex items-center gap-3"><button data-mv="-1" data-i="${index}" ${index === 0 ? 'disabled' : ''}>▲</button>
      <button data-mv="1" data-i="${index}" ${index === cmsData.sections.length - 1 ? 'disabled' : ''}>▼</button>
      <label class="inline-flex items-center text-sm">
        <input type="checkbox" class="section-toggle" data-key="${escapeHtml(section.key)}" ${section.isEnabled ? 'checked' : ''}>
        <span class="ml-2">On</span>
      </label></div>
    </div>`).join('');
  container.querySelectorAll('[data-mv]').forEach(button => {
    button.onclick = async () => {
      const sections = cmsData.sections;
      const index = Number(button.dataset.i);
      const target = index + Number(button.dataset.mv);
      if (target < 0 || target >= sections.length) return;
      [sections[index], sections[target]] = [sections[target], sections[index]];
      try {
        await adminApi('/cms/sections/reorder', { method: 'PUT', body: { keys: sections.map(section => section.key) } });
        renderHomepageSections();
      } catch (error) {
        [sections[index], sections[target]] = [sections[target], sections[index]];
        renderHomepageSections();
        showToast(error.message, 'error');
      }
    };
  });
  container.querySelectorAll('.section-toggle').forEach(toggle => {
    toggle.onchange = async () => {
      try {
        await adminApi('/cms/sections/' + encodeURIComponent(toggle.dataset.key), {
          method: 'PUT',
          body: { isEnabled: toggle.checked }
        });
        showToast('Saved');
      } catch (error) {
        toggle.checked = !toggle.checked;
        showToast(error.message, 'error');
      }
    };
  });
}

function renderBanners() {
  const container = $('bannersList');
  container.innerHTML = cmsData.banners.length ? cmsData.banners.map(banner => `
    <div class="flex items-center justify-between rounded-lg border p-3">
      <div><p class="font-semibold">${escapeHtml(banner.title)}</p>
        <p class="text-xs text-slate-500">${escapeHtml(banner.location)} • ${escapeHtml(banner.schedule)}</p></div>
      <div class="flex gap-2">
        <span class="rounded bg-slate-50 px-2 py-1 text-sm">${escapeHtml(banner.status)}</span>
        <button class="edit-banner-btn rounded-xl border px-3 py-1" data-id="${escapeHtml(banner.id)}">Edit</button>
        <button class="delete-banner-btn rounded-xl border px-3 py-1" data-id="${escapeHtml(banner.id)}">Delete</button>
      </div>
    </div>`).join('') : '<p class="p-4 text-sm text-slate-500">No banners.</p>';
  container.querySelectorAll('.edit-banner-btn').forEach(button => {
    button.onclick = () => openBannerForm(cmsData.banners.find(item => String(item.id) === button.dataset.id));
  });
  container.querySelectorAll('.delete-banner-btn').forEach(button => {
    button.onclick = async () => {
      if (!(await mmConfirm({ title: 'Delete banner', message: 'This removes the banner from the site.', confirmText: 'Delete' }))) return;
      try {
        await adminApi('/cms/banners/' + encodeURIComponent(button.dataset.id), { method: 'DELETE' });
        await loadCms();
        await initializeWebsiteCMSPage(true);
      } catch (error) {
        showToast(error.message, 'error');
      }
    };
  });
}

function renderActivity() {
  $('cmsActivity').innerHTML = cmsData.activity.map(item =>
    `<div class="border-b py-2 text-sm text-slate-700">${escapeHtml(item)}</div>`
  ).join('');
}

function openEditorById(id) {
  const page = cmsData.pages.find(item => String(item.id) === String(id));
  if (page) openEditor(page.name);
}

function openEditor(pageName) {
  const page = cmsData.pages.find(item => item.name === pageName);
  window.cmsId = page?.id || null;
  $('cmsEditorDrawer').classList.remove('hidden');
  $('cmsEditorDrawer').classList.add('active');
  $('editorTitle').textContent = page ? `Edit: ${page.name}` : 'New page';
  $('pageTitleInput').value = page?.raw.title || '';
  $('pageSlugInput').value = page?.raw.slug || '';
  $('metaTitleInput').value = page?.raw.metaTitle || '';
  $('metaDescriptionInput').value = page?.raw.metaDescription || '';
  $('keywordsInput').value = page?.raw.keywords || '';
  $('pageStatusSelect').value = (page?.raw.status || 'draft').toLowerCase();
  $('richContent').value = page?.raw.content || '';
}

function closeEditor() {
  $('cmsEditorDrawer').classList.add('hidden');
  $('cmsEditorDrawer').classList.remove('active');
}

async function savePage(status) {
  const body = {
    title: $('pageTitleInput').value,
    slug: $('pageSlugInput').value,
    content: $('richContent').value,
    metaTitle: $('metaTitleInput').value,
    metaDescription: $('metaDescriptionInput').value,
    keywords: $('keywordsInput').value,
    status
  };
  if (status === 'scheduled') {
    const publishAt = await mmPrompt({ title: 'Schedule publish', type: 'datetime-local', confirmText: 'Schedule' });
    if (!publishAt) return;
    const date = new Date(publishAt);
    if (Number.isNaN(date.getTime())) {
      showToast('The publish date is invalid.', 'error');
      return;
    }
    body.publishAt = date.toISOString();
  }
  try {
    await adminApi(window.cmsId ? '/cms/pages/' + encodeURIComponent(window.cmsId) : '/cms/pages', {
      method: window.cmsId ? 'PUT' : 'POST',
      body
    });
    closeEditor();
    await loadCms();
    await initializeWebsiteCMSPage(true);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function openBannerForm(banner) {
  window.cmsBannerId = banner?.id || null;
  const form = $('cmsBannerForm');
  form.reset();
  $('bannerFormTitle').textContent = banner ? 'Edit Banner' : 'Create Banner';
  $('bannerTitleInput').value = banner?.raw.title || '';
  $('bannerLocationInput').value = banner?.raw.location || 'homepage_hero';
  $('bannerLinkInput').value = banner?.raw.linkUrl || '';
  $('bannerSortInput').value = banner?.raw.sortOrder ?? 0;
  $('bannerStartsAtInput').value = banner?.raw.startsAt ? String(banner.raw.startsAt).slice(0, 16) : '';
  $('bannerEndsAtInput').value = banner?.raw.endsAt ? String(banner.raw.endsAt).slice(0, 16) : '';
  $('bannerStatusSelect').value = banner?.raw.isActive === false ? 'draft' : 'active';
  $('bannerImageInput').required = !banner;
  form.classList.remove('hidden');
}

async function saveBanner(event) {
  event.preventDefault();
  const form = $('cmsBannerForm');
  const body = new FormData(form);
  body.set('isActive', body.get('status') !== 'draft');
  body.delete('status');
  body.delete('image');
  for (const key of ['startsAt', 'endsAt']) {
    const value = body.get(key);
    if (value) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        showToast(`Invalid banner ${key === 'startsAt' ? 'start' : 'end'} date.`, 'error');
        return;
      }
      body.set(key, date.toISOString());
    }
  }
  const image = $('bannerImageInput').files[0];
  if (image) body.append('image', image);
  try {
    await adminApi(window.cmsBannerId ? '/cms/banners/' + encodeURIComponent(window.cmsBannerId) : '/cms/banners', {
      method: window.cmsBannerId ? 'PUT' : 'POST',
      body
    });
    form.classList.add('hidden');
    await loadCms();
    await initializeWebsiteCMSPage(true);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function loadBlog() {
  blogPosts = (await adminApi('/cms/blog')).posts;
  const list = $('blogList');
  list.innerHTML = blogPosts.map(post => `<div class="flex items-center justify-between rounded-lg border p-3"><div class="flex items-center gap-3">
    ${post.coverImageUrl ? `<img src="${escapeHtml(post.coverImageUrl)}" class="h-10 w-14 rounded object-cover" alt="">` : ''}
    <div><p class="font-semibold">${escapeHtml(post.title)}</p><p class="text-xs text-slate-500">${escapeHtml(post.status)} · ${fmtDate(post.publishedAt || post.updatedAt)}</p></div></div>
    <div class="flex gap-2"><button data-ed="${escapeHtml(post.id)}" class="rounded-xl border px-3 py-1">Edit</button><button data-del="${escapeHtml(post.id)}" class="rounded-xl border px-3 py-1 text-red-600">Delete</button></div></div>`).join('') || '<p class="text-sm text-slate-500">No posts yet.</p>';
  list.querySelectorAll('[data-ed]').forEach(button => {
    button.onclick = () => postForm(blogPosts.find(post => String(post.id) === button.dataset.ed));
  });
  list.querySelectorAll('[data-del]').forEach(button => {
    button.onclick = async () => {
      if (!(await mmConfirm({ title: 'Delete post', message: 'This cannot be undone.', confirmText: 'Delete' }))) return;
      try {
        await adminApi('/cms/blog/' + encodeURIComponent(button.dataset.del), { method: 'DELETE' });
        await loadBlog();
      } catch (error) {
        showToast(error.message, 'error');
      }
    };
  });
}

function postForm(post) {
  formModal({
    title: post ? 'Edit post' : 'New post',
    values: post ? { ...post, publishedAt: dtl(post.publishedAt) } : { status: 'published', authorName: 'MarketMix Team' },
    fields: [
      { name: 'title', label: 'Title', required: true },
      { name: 'excerpt', label: 'Excerpt (max 300 chars)', type: 'textarea' },
      { name: 'content', label: 'Content (blank line = new paragraph)', type: 'textarea', rows: 10 },
      { name: 'authorName', label: 'Author' },
      { name: 'status', label: 'Status', type: 'select', options: ['draft', 'published', 'scheduled'] },
      { name: 'publishedAt', label: 'Publish at (scheduled only)', type: 'datetime-local' },
      { name: 'cover', label: 'Cover image', type: 'file' }
    ],
    onSubmit: async (values, formData) => {
      if (values.publishedAt) formData.set('publishedAt', iso(values.publishedAt));
      await adminApi(post ? '/cms/blog/' + encodeURIComponent(post.id) : '/cms/blog', { method: post ? 'PUT' : 'POST', body: formData });
      await loadBlog();
    }
  });
}

function renderPagePreviewHtml(pageName) {
  const page = cmsData.pages.find(item => item.name === pageName);
  if (!page) return '';
  return `<div class="space-y-4">
    <p class="text-sm text-slate-500">${escapeHtml(page.category || '')} • ${escapeHtml(page.status)} • Updated ${escapeHtml(page.updated)}</p>
    <h4 class="text-xl font-semibold text-slate-900">${escapeHtml(page.name)}</h4>
    <pre class="whitespace-pre-wrap text-sm text-slate-700">${escapeHtml(page.raw.content || '')}</pre>
  </div>`;
}

function renderSitePreviewHtml() {
  const links = cmsData.pages.map(page => `
    <li class="rounded border px-3 py-2">
      <button class="text-blue-600" data-preview-page="${escapeHtml(page.id)}">${escapeHtml(page.name)} — ${escapeHtml(page.category || '')}</button>
    </li>`).join('');
  return `<div class="space-y-3"><p class="text-sm text-slate-500">Choose a page to preview.</p><ul class="space-y-2">${links}</ul></div>`;
}

function openPreview(title, html) {
  $('previewTitle').textContent = title;
  $('cmsPreviewContent').innerHTML = html;
  $('cmsPreviewDrawer').classList.remove('hidden');
  $('cmsPreviewContent').querySelectorAll('[data-preview-page]').forEach(button => {
    button.onclick = () => {
      const page = cmsData.pages.find(item => String(item.id) === button.dataset.previewPage);
      if (page) openPreview(`Page: ${page.name}`, renderPagePreviewHtml(page.name));
    };
  });
}

function closePreview() {
  $('cmsPreviewDrawer').classList.add('hidden');
}

async function initializeWebsiteCMSPage(skipLoad) {
  if (!skipLoad) {
    try {
      await loadCms();
    } catch (error) {
      showToast(error.message, 'error');
      return;
    }
  }
  renderCmsSummaryCards();
  renderPagesTable();
  renderHomepageSections();
  renderBanners();
  renderActivity();
  $('overviewTotalPages').textContent = String(cmsData.pages.length);
  $('overviewPublishedToday').textContent = cmsData.summary.publishedToday ?? '—';
  $('overviewScheduled').textContent = cmsData.summary.scheduled ?? '—';
  $('overviewHomepageVersion').textContent = cmsData.summary.homepageVersion ?? '—';
  $('overviewPromos').textContent = cmsData.summary.activePromotions ?? '—';
  $('overviewSeo').textContent = cmsData.summary.seoHealth ?? '—';

  $('refreshCmsBtn').onclick = () => initializeWebsiteCMSPage();
  $('createPageBtn').onclick = () => openEditor('');
  $('previewSiteBtn').onclick = () => openPreview('Website Preview', renderSitePreviewHtml());
  $('saveDraftCms').onclick = () => savePage('draft');
  $('publishCms').onclick = () => savePage('published');
  $('scheduleCms').onclick = () => savePage('scheduled');
  $('previewCms').onclick = () => openPreview('Page Preview', `<pre class="whitespace-pre-wrap">${escapeHtml($('richContent').value)}</pre>`);
  $('createBannerBtn').onclick = () => openBannerForm(null);
  $('newPostBtn').onclick = () => postForm();
  loadBlog().catch(error => showToast(error.message, 'error'));
  $('closeBannerForm').onclick = () => $('cmsBannerForm').classList.add('hidden');
  $('cmsBannerForm').onsubmit = saveBanner;
  $('cmsEditorForm').onsubmit = event => event.preventDefault();
  document.querySelectorAll('[data-close-drawer]').forEach(element => { element.onclick = closeEditor; });
  document.querySelectorAll('[data-close-preview]').forEach(element => { element.onclick = closePreview; });
}

window.initializeWebsiteCMSPage = initializeWebsiteCMSPage;
