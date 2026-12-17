window.addEventListener('DOMContentLoaded', async () => {
  const API = 'https://marketmix-backend.onrender.com/api';
  const NOTIF_POLL_INTERVAL = 3 * 60 * 1000;
  const _cache = new Map();
  let cart = JSON.parse(localStorage.getItem('cart')) || [];
  let cachedCategories = null;
  const naira = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const FALLBACK = '../images/marketplace.png';
  let homeData = null, heroTimer = null, flashTimer = null;
  let lastHome = 0, heroSig = '', homeLoading = false;
  const featuredStoreImpressionsStarted = new Set();
  const featuredStoreImpressionRequestIds = new Map();
  let featuredStoreObserver = null;

  async function cachedFetch(url, ttlMs = 5 * 60 * 1000) {
    const cached = _cache.get(url);
    if (cached && Date.now() - cached.ts < ttlMs) return cached.data;
    const res = await fetch(url);
    const data = await res.json();
    _cache.set(url, { data, ts: Date.now() });
    return data;
  }

  // =====================================================
  // INITIALIZE NOTIFICATION MANAGER
  // =====================================================
  if (typeof window.getBuyerId !== 'function') {
    window.getBuyerId = function() {
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        return u && (u.id || u.userId || u.buyerId) ? (u.id || u.userId || u.buyerId) : (localStorage.getItem('buyerId') || localStorage.getItem('buyer_id') || null);
      } catch (e) {
        return localStorage.getItem('buyerId') || localStorage.getItem('buyer_id') || null;
      }
    };
  }
  const buyerId = window.getBuyerId();
  if (buyerId && typeof NotificationManager !== 'undefined') {
    NotificationManager.cache.fetchInterval = NOTIF_POLL_INTERVAL;
    await NotificationManager.init(buyerId);

    window.addEventListener('pageshow', async () => {
      if (!buyerId || typeof NotificationManager === 'undefined') return;
      await NotificationManager.syncUnreadCounts(buyerId);
    });

    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState === 'visible' && buyerId && typeof NotificationManager !== 'undefined') {
        await NotificationManager.syncUnreadCounts(buyerId);
      }
    });
  }

  // =====================================================
  // NOTIFICATION INTEGRATION
  // =====================================================
  window.updateAccountNotification = function(count) {
    const badge = document.getElementById('accountNotificationBadge');
    if (count > 0) {
      badge.textContent = count;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  };
  function escapeHtml(t) {
    if (!t) return '';
    return String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[c]));
  }

  const E = escapeHtml;

  function normCat(s) {
    return s ? String(s).toLowerCase().replace(/\s+/g,' ').trim() : '';
  }

  function formatMs(ms) {
    if (ms <= 0) return '00:00:00';
    const s = Math.floor(ms/1000), h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sc = s%60;
    const p = n => String(n).padStart(2,'0');
    return `${p(h)}:${p(m)}:${p(sc)}`;
  }

  function updateCartCount() {
    const c = cart.reduce((s,i) => s+(i.quantity||1), 0);
    document.querySelectorAll('.cart-count, #mm-cart-count, [data-cart-badge]').forEach(el => {
      el.textContent = c;
      el.style.display = c > 0 ? 'inline-block' : 'none';
    });
  }

  function saveCart() {
    localStorage.setItem('cart', JSON.stringify(cart));
    updateCartCount();
    window.dispatchEvent(new CustomEvent('cartUpdated'));
  }

  function syncCartFromStorage() {
    try {
      const s = JSON.parse(localStorage.getItem('cart')) || [];
      if (JSON.stringify(s) !== JSON.stringify(cart)) { cart = s; updateCartCount(); }
    } catch(e) { cart = []; updateCartCount(); }
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('show'), 50);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2000);
  }

  function parseSelectableOptions(value) {
    if (value == null) return [];
    if (Array.isArray(value)) return value.flatMap(v => parseSelectableOptions(v)).filter(Boolean);
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed.flatMap(v => parseSelectableOptions(v)).filter(Boolean);
        if (parsed && typeof parsed === 'object') return Object.values(parsed).flatMap(v => parseSelectableOptions(v)).filter(Boolean);
      } catch (_) {}
      return value.split(',').map(s => s.trim()).filter(Boolean);
    }
    if (typeof value === 'object') return Object.values(value).flatMap(v => parseSelectableOptions(v)).filter(Boolean);
    return [];
  }

  function getSelectableSpecifications(product) {
    if (!product) return [];
    const specs = [];
    const add = (key, label) => {
      const values = parseSelectableOptions(product[key]);
      if (values.length > 1) specs.push({ key: label || key, values });
    };
    add('variants', 'variants');
    add('size', 'size');
    add('color', 'color');
    add('storage', 'storage');
    add('material', 'material');
    add('style', 'style');
    add('gender', 'gender');
    const metaKeys = ['specifications', 'category_meta', 'dynamic_fields', 'attributes', 'options'];
    for (const key of metaKeys) {
      const value = product[key];
      if (value == null) continue;
      if (Array.isArray(value) && value.length > 1) {
        specs.push({ key, values: value });
        continue;
      }
      if (typeof value === 'string') {
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed) && parsed.length > 1) {
            specs.push({ key, values: parsed });
            continue;
          }
          if (parsed && typeof parsed === 'object') {
            for (const [sub, val] of Object.entries(parsed)) {
              const values = parseSelectableOptions(val);
              if (values.length > 1) specs.push({ key: `${key}.${sub}`, values });
            }
            continue;
          }
        } catch (_) {
          const values = value.split(',').map(s => s.trim()).filter(Boolean);
          if (values.length > 1) specs.push({ key, values });
        }
        continue;
      }
      if (typeof value === 'object') {
        for (const [sub, val] of Object.entries(value)) {
          const values = parseSelectableOptions(val);
          if (values.length > 1) specs.push({ key: `${key}.${sub}`, values });
        }
      }
    }
    const seen = new Set();
    return specs.filter(spec => {
      const id = `${spec.key}:${spec.values.join('|')}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  async function addToBackendCart(product) {
    const token = localStorage.getItem('token');
    if (!token) { showToast('Please login to add items'); setTimeout(() => window.location.href='login for buyers.html', 1500); return false; }
    try {
      const r = await fetch(`${API}/cart/add`, {
        method:'POST', headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},
        body: JSON.stringify({ product_id: product.productId || btoa(product.name).substring(0,36), quantity:1 })
      });
      const d = await r.json();
      if (!r.ok) { showToast(d.message || 'Error'); return false; }
      return true;
    } catch(e) { return false; }
  }

  async function addToCart(product) {
    if (!product?.name) return;
    const token = localStorage.getItem('token');
    if (token) await addToBackendCart(product);
    const ex = cart.find(i => i.name === product.name);
    ex ? ex.quantity = (ex.quantity||1)+1 : cart.push({...product, quantity:1});
    saveCart();
    showToast(`${product.name} added to cart`);

    // Create notification
    const buyerId = getBuyerId();
    if (buyerId && typeof NotificationManager !== 'undefined') {
      await NotificationManager.createNotification(buyerId, {
        title: 'Item Added to Cart',
        message: `${product.name} has been added to your cart`,
        type: 'cart',
        link: '/buyers/cart.html'
      });
    }
  }

  function attachCartListeners() {
    // Keep call sites intact. Add-to-cart button clicks are handled via delegation.
  }

  async function handleAddToCartButtonClick(e) {
    const btn = e.target.closest && e.target.closest('.add-to-cart');
    if (!btn) return;
    e.stopPropagation();
    if (btn.disabled) return;
    const card = btn.closest('.product-card,.flash-card,.recommended-item');
    if (!card) return;
    const productId = card.dataset.productId || null;
    if (productId) {
      try {
        const API_BASE = 'https://marketmix-backend.onrender.com/api';
        const resp = await fetch(`${API_BASE}/products/${encodeURIComponent(productId)}`);
        if (resp.ok) {
          const pd = await resp.json(); const prod = pd.data || pd;
          const specs = getSelectableSpecifications(prod);
          if (specs.length) {
            console.log('Product requires specifications:', prod.id || productId, specs);
            showToast('Please choose your product specifications.');
            setTimeout(() => window.location.href = `product.html?id=${encodeURIComponent(prod.id || productId)}`, 500);
            return;
          }
        }
      } catch (err) {}
    }

    btn.disabled = true;
    const name = (card.querySelector('.product-name,h3,h4')?.textContent || '').trim();
    const price = +card.dataset.price || parseFloat((card.querySelector('.price')?.textContent || '').replace(/[^\d.]/g,'')) || 0;
    const image = card.querySelector('img')?.src || '';
    const orig = btn.textContent;

    await addToCart({name, price, image, productId});
    btn.textContent = 'Added';
    btn.classList.add('added');
    setTimeout(() => { btn.textContent = orig; btn.classList.remove('added'); btn.disabled = false; }, 2000);
  }

  function attachCardClicks(container) {
    if (!container) return;
    container.querySelectorAll('.product-card,.flash-card,.recommended-item').forEach(card => {
      const id = card.dataset.productId;
      if (!id || card.dataset.cc) return;
      card.dataset.cc = '1'; card.style.cursor = 'pointer';
      card.addEventListener('click', e => { if (!e.target.closest('.add-to-cart')) window.location.href = `product.html?id=${id}`; });
    });
  }

  document.body.addEventListener('click', handleAddToCartButtonClick);

  document.body.addEventListener('click', async (e) => {
  const btn = e.target.closest('.prod-wish-btn');
  if (!btn) return;
  e.stopPropagation();
  await toggleWishlist(btn);
});

async function toggleWishlist(btn) {
  const productId = btn.dataset.id;
  const icon = btn.querySelector('i');
  const isActive = btn.classList.contains('active');
  const token = localStorage.getItem('token');

  // Optimistic UI
  btn.classList.toggle('active');
  icon.className = isActive ? 'far fa-heart' : 'fas fa-heart';

  try {
    if (!token) {
      let wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
      if (isActive) {
        wishlist = wishlist.filter(item => (item.id || item.product_id) !== productId);
      } else {
        wishlist.push({ id: productId });
      }
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      showToast(isActive ? 'Removed from wishlist' : 'Added to wishlist!');
      return;
    }

    if (isActive) {
      const res = await fetch(`${API}/wishlist`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      const item = (data.data?.items || []).find(i => i.product_id === productId);
      if (item) {
        await fetch(`${API}/wishlist/remove/${item.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      showToast('Removed from wishlist');
    } else {
      await fetch(`${API}/wishlist/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ product_id: productId })
      });
      showToast('Added to wishlist!');
    }
  } catch (err) {
    console.error('Wishlist toggle failed:', err);
    btn.classList.toggle('active');
    icon.className = isActive ? 'fas fa-heart' : 'far fa-heart';
    showToast('Something went wrong');
  }
}

  const imgTag = (src, alt, cls = '') => `<img ${cls ? `class="${E(cls)}"` : ''} src="${E(src || FALLBACK)}" alt="${E(alt)}" loading="lazy" width="300" height="300" onerror="this.onerror=null;this.src='${FALLBACK}'">`;
  const priceHtml = product => `${naira(product.price)}${product.oldPrice ? ` <span style="text-decoration:line-through;font-size:11px;color:#9ca3af">${naira(product.oldPrice)}</span>` : ''}`;
  const normalize = product => ({ id: product.id, name: product.name, image: product.main_image_url, price: +product.price, oldPrice: null, category: '' });

  function renderCard(product) {
    return `<div class="product-card" data-product-id="${E(product.id)}" data-price="${product.price}" data-category="${E(normCat(product.category))}">
      <div class="prod-img-wrap" style="position:relative">${imgTag(product.image, product.name)}
        <button class="prod-wish-btn" data-id="${E(product.id)}" title="Add to wishlist" style="position:absolute;top:8px;right:8px;width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.9);border:none;cursor:pointer;color:#94a3b8;z-index:2"><i class="far fa-heart"></i></button></div>
      <div class="product-info"><div class="product-name">${E(product.name)}</div><div class="meta"><div class="price">${priceHtml(product)}</div></div></div>
      <button class="add-to-cart">Add to Cart</button></div>`;
  }

  async function getCategories() {
    if (cachedCategories) return cachedCategories;
    const d = await cachedFetch(`${API}/categories`, 30 * 60 * 1000);
    cachedCategories = d.data || [];
    return cachedCategories;
  }

  const catIcons = {
    'Electronics':'📱','Fashion':'👕','Home & Garden':'🏠','Sports & Outdoors':'⚽',
    'Books & Media':'📚','Toys & Games':'🎮','Health & Beauty':'💄','Automotive':'🚗',
    'Jewelry':'💍','Pet Supplies':'🐾'
  };

function makeFloatingList(btn, items) {
  let list = document.getElementById('floating-cat-list');
  if (!list) {
    list = document.createElement('div');
    list.id = 'floating-cat-list';
    list.style.cssText = 'position:fixed;background:white;border:1px solid #ddd;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,0.18);z-index:99999;min-width:200px;max-height:300px;overflow-y:auto;display:none';
    document.body.appendChild(list);
  }
  list.innerHTML = items;

  if (list.style.display === 'none') {
    function reposition() {
      const r = btn.getBoundingClientRect();
      list.style.top = (r.bottom + 6) + 'px';
      list.style.left = r.left + 'px';
    }
    reposition();
    list.style.display = 'block';
    window.addEventListener('scroll', reposition);
    setTimeout(() => {
      document.addEventListener('click', function hide(e) {
        if (!list.contains(e.target) && e.target !== btn) {
          list.style.display = 'none';
          window.removeEventListener('scroll', reposition);
          document.removeEventListener('click', hide);
        }
      });
    }, 0);
  } else {
    list.style.display = 'none';
  }
}
  function buildFilterDropdown(sectionId, section, restore) {
    const wrap = document.getElementById(sectionId);
    const allButton = wrap?.querySelector('[data-category="all"]');
    if (!allButton) return;
    const dropdownButton = document.createElement('button');
    dropdownButton.className = 'filter-btn';
    dropdownButton.innerHTML = 'Category <span style="font-size:10px">▼</span>';
    wrap.appendChild(dropdownButton);
    allButton.onclick = () => {
      allButton.classList.add('active');
      dropdownButton.classList.remove('active');
      restore();
    };
    dropdownButton.onclick = event => {
      event.stopPropagation();
      getCategories().then(categories => {
        makeFloatingList(dropdownButton, categories.map(category => `<div data-id="${E(category.id)}" style="padding:10px 14px;cursor:pointer;font-size:14px;border-bottom:1px solid #f0f0f0">${catIcons[category.name] || '📦'} ${E(category.name)}</div>`).join(''));
        document.querySelectorAll('#floating-cat-list [data-id]').forEach(item => {
          item.onclick = async () => {
            document.getElementById('floating-cat-list').style.display = 'none';
            dropdownButton.classList.add('active');
            allButton.classList.remove('active');
            try {
              const response = await cachedFetch(`${API}/categories/${encodeURIComponent(item.dataset.id)}/products?limit=12`, 120000);
              renderGrid(`.${section}-grid`, (response.data || []).map(normalize));
              syncWishlistHearts();
            } catch (error) {
              showToast('Unable to load category products.');
              console.error('Category products request failed:', error);
            }
          };
        });
      }).catch(error => {
        showToast('Unable to load categories.');
        console.error('Category list request failed:', error);
      });
    };
  }

  const flashCard = product => `<div class="flash-card" data-product-id="${E(product.id)}" data-price="${product.price}">${imgTag(product.image, product.name)}<h4>${E(product.name)}</h4><p class="price">${priceHtml(product)}</p><button class="add-to-cart">Add to Cart</button></div>`;
  const recCard = product => `<div class="recommended-item" data-product-id="${E(product.id)}" data-price="${product.price}">${imgTag(product.image, product.name)}<h4>${E(product.name)}</h4><p class="price">${naira(product.price)}</p><button class="add-to-cart">Add to Cart</button></div>`;

  function renderGrid(selector, list, template = renderCard) {
    const grid = document.querySelector(selector);
    if (!grid) return;
    grid.innerHTML = list.length ? list.map(template).join('') : '<div style="grid-column:1/-1;padding:20px;color:#666;text-align:center">No products yet</div>';
    attachCardClicks(grid);
  }

  function applySections(sections, order) {
    const main = document.querySelector('.main-content');
    const footer = main.querySelector('footer');
    order.forEach(key => {
      if (key === 'footer') return;
      const element = main.querySelector(`[data-section="${key}"]`);
      if (element) main.insertBefore(element, footer);
    });
    main.querySelectorAll('[data-section]').forEach(element => {
      element.style.display = sections[element.dataset.section] === false ? 'none' : '';
    });
  }

  function renderHero(slides) {
    const signature = JSON.stringify(slides);
    if (signature === heroSig) return;
    heroSig = signature;
    const box = document.getElementById('heroSlides');
    clearInterval(heroTimer);
    box.innerHTML = slides.map((slide, index) => `<img class="slide ${index ? '' : 'active'}" style="cursor:pointer" src="${E(slide.image)}" alt="${E(slide.title || '')}" data-href="${E(slide.href || '')}">`).join('');
    box.onclick = event => {
      const href = event.target.dataset?.href;
      if (href) location.href = href;
    };
    const elements = box.querySelectorAll('.slide');
    let index = 0;
    if (elements.length > 1) heroTimer = setInterval(() => {
      elements[index].classList.remove('active');
      index = (index + 1) % elements.length;
      elements[index].classList.add('active');
    }, 4000);
  }

  function renderFlash(list) {
    const container = document.getElementById('flashProducts');
    const countdown = document.getElementById('countdown');
    clearInterval(flashTimer);
    if (!list.length) {
      container.innerHTML = '<p style="text-align:center;padding:20px;color:#666">No flash sales active</p>';
      countdown.textContent = '';
      return;
    }
    container.innerHTML = list.map(flashCard).join('');
    attachCardClicks(container);
    const end = Math.min(...list.map(product => Date.parse(product.flashEnd)));
    const tick = () => {
      const remaining = end - Date.now();
      if (remaining <= 0) {
        clearInterval(flashTimer);
        countdown.textContent = '';
        loadHome();
      } else {
        countdown.textContent = formatMs(remaining);
      }
    };
    tick();
    flashTimer = setInterval(tick, 1000);
  }

  function renderCategories(categories) {
    document.getElementById('categoriesContainer').innerHTML = categories.map(category => `<a href="buyers-category.html?id=${E(category.id)}" class="category-card"><div class="category-icon">${catIcons[category.name] || '📦'}</div>
      <div><div class="category-name">${E(category.name)}</div><div class="category-count">${category.product_count || 0} items</div></div></a>`).join('');
  }

  function renderBlog(posts) {
    const wrapper = document.querySelector('.blog-cards');
    if (!wrapper) return;
    wrapper.innerHTML = posts.map(post => `<div class="blog-card">${imgTag(post.cover_image_url, '')}<h3>${E(post.title)}</h3><p>${E(post.excerpt || '')}</p>
      <a href="blog details.html?slug=${encodeURIComponent(post.slug)}">Read More</a></div>`).join('');
    const section = document.querySelector('.blog-section');
    if (!posts.length) section.style.display = 'none';
    else {
      section.style.display = homeData.sections.blog === false ? 'none' : '';
      initBlogSlider();
    }
  }

  const refreshHome = () => {
    if (Date.now() - lastHome > 20000) loadHome();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshHome(); });
  window.addEventListener('pageshow', refreshHome);
  setInterval(() => { if (!document.hidden) refreshHome(); }, 60000);

  async function loadHome() {
    if (homeLoading) return;
    homeLoading = true;
    try {
      homeData = (await (await fetch(`${API}/home`, { cache: 'no-cache' })).json()).data;
      lastHome = Date.now();
      applySections(homeData.sections, homeData.order);
      renderHero(homeData.hero);
      renderFlash(homeData.flash);
      renderCategories(homeData.categories);
      renderGrid('.best-selling-grid', homeData.bestSellers);
      renderGrid('.new-arrivals-grid', homeData.newArrivals);
      renderGrid('.recommended-grid', homeData.recommended, recCard);
      renderBlog(homeData.blog);
      syncWishlistHearts();
    } catch (error) {
      console.error('loadHome', error);
    } finally {
      homeLoading = false;
    }
  }

  async function syncWishlistHearts() {
  const token = localStorage.getItem('token');
  let wishedIds = [];
  try {
    if (token) {
      const res = await fetch(`${API}/wishlist`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      wishedIds = (data.data?.items || []).map(i => i.product_id);
    } else {
      const wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
      wishedIds = wishlist.map(i => i.id || i.product_id);
    }
  } catch (e) { return; }

  wishedIds.forEach(id => {
    const btn = document.querySelector(`.prod-wish-btn[data-id="${id}"]`);
    if (btn) {
      btn.classList.add('active');
      btn.querySelector('i').className = 'fas fa-heart';
    }
  });
}

  async function loadBrands() {
    const container = document.getElementById('brandCarousel');
    if (!container) return;
    try {
      const r = await fetch(`${API}/seller/public?limit=8`);
      const d = await r.json();
      if (!r.ok||!d.data?.sellers?.length) return;
      const seenStoreIds = new Set();
      const sellers = d.data.sellers.filter((seller) => {
        const storeId = seller.storeId || seller.store_id;
        const sellerId = seller.sellerId || seller.seller_id;
        if (!storeId || !sellerId || seenStoreIds.has(String(storeId))) return false;
        seenStoreIds.add(String(storeId));
        return true;
      });
      container.innerHTML = sellers.map(s => {
        const storeId = s.storeId || s.store_id;
        const sellerId = s.sellerId || s.seller_id;
        const logo = s.storeLogo||`https://ui-avatars.com/api/?name=${encodeURIComponent(s.businessName)}&background=F97316&color=fff&size=100`;
        const feat = s.featuredProductImage||'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=300';
        const storeHref = `store-id.html?store=${encodeURIComponent(storeId)}`;
        return `<a href="${storeHref}" class="brand-card"
          data-store-id="${escapeHtml(String(storeId))}"
          data-seller-id="${escapeHtml(String(sellerId))}">
          <img src="${logo}" alt="${escapeHtml(s.businessName)}" class="brand-logo" loading="lazy" decoding="async" width="100" height="100" onerror="this.src='${logo}'">
          <h3>${escapeHtml(s.businessName)}</h3><p class="muted">${escapeHtml(s.category||'Marketplace')}</p>
          <img src="${feat}" class="featured-product" alt="" loading="lazy" decoding="async" width="300" height="300" onerror="this.src='marketplace.png'"></a>`;
      }).join('');
      observeFeaturedStoreCards(container);
    } catch(e) {
      console.error('Unable to load Featured Stores:', e);
    }
  }

  async function trackFeaturedStoreImpression(storeId) {
    if (!storeId || featuredStoreImpressionsStarted.has(storeId)) return;
    featuredStoreImpressionsStarted.add(storeId);

    let requestId = featuredStoreImpressionRequestIds.get(storeId);
    if (!requestId) {
      try {
        requestId = crypto.randomUUID();
        featuredStoreImpressionRequestIds.set(storeId, requestId);
      } catch (error) {
        console.warn('Unable to generate Featured Store impression request ID:', error);
        return;
      }
    }

    const sendRequest = async (attempt = 0) => {
      try {
        const response = await fetch(
          `${API}/seller/stores/public/${encodeURIComponent(storeId)}/featured-impression`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ request_id: requestId })
          }
        );
        if (response.ok) return;
        if (response.status >= 500 && attempt === 0) return sendRequest(attempt + 1);
        console.warn('Featured Store impression was not recorded.');
      } catch (error) {
        if (attempt === 0) return sendRequest(attempt + 1);
        console.warn('Unable to record Featured Store impression:', error);
      }
    };

    return sendRequest();
  }

  function observeFeaturedStoreCards(container) {
    if (featuredStoreObserver) featuredStoreObserver.disconnect();
    const cards = container.querySelectorAll('.brand-card[data-store-id]');
    if (typeof IntersectionObserver !== 'function') return;

    featuredStoreObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) return;
        featuredStoreObserver.unobserve(entry.target);
        trackFeaturedStoreImpression(entry.target.dataset.storeId);
      });
    }, { threshold: 0.5 });
    cards.forEach((card) => featuredStoreObserver.observe(card));
  }

 async function loadFollowedShops() {
  const container = document.getElementById('shopStrip');
  const emptyMsg = document.getElementById('followingEmpty');
  if (!container) return;

  const token = localStorage.getItem('token');
  if (!token) {
    container.innerHTML = '';
    if (emptyMsg) emptyMsg.style.display = 'flex';
    return;
  }

  try {
    const r = await fetch(`${API}/shops/following?limit=6`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const d = await r.json();
    const shops = d?.data?.shops || [];

    if (!shops.length) {
      container.innerHTML = '';
      if (emptyMsg) emptyMsg.style.display = 'flex';
      return;
    }

    if (emptyMsg) emptyMsg.style.display = 'none';
    container.innerHTML = shops.map(s => {
      const logo = s.store_logo ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(s.business_name)}&background=F97316&color=fff&size=150`;
      const storeHref = s.store_id || s.storeId
        ? `store-id.html?store=${encodeURIComponent(s.store_id || s.storeId)}`
        : `store-id.html?seller=${encodeURIComponent(s.seller_id || s.sellerId)}`;
      return `<a href="${storeHref}" title="${escapeHtml(s.business_name)}" class="following-shop-item">
        <img src="${escapeHtml(logo)}" alt="${escapeHtml(s.business_name)}"
          loading="lazy" decoding="async" width="150" height="150"
          onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(s.business_name)}&background=F97316&color=fff&size=150'">
        <span class="shop-name">${escapeHtml(s.business_name)}</span>
        ${s.is_verified ? '<span class="verified-badge" title="Verified">✓</span>' : ''}
      </a>`;
    }).join('');
  } catch (e) {
    console.error('loadFollowedShops', e);
  }
}

  let _lastFollowFetch = 0;
  async function loadFollowedShopsThrottled() {
    if (Date.now() - _lastFollowFetch < 2 * 60 * 1000) return;
    _lastFollowFetch = Date.now();
    await loadFollowedShops();
  }

  const searchInput = document.getElementById('searchInput');
  const searchAC = document.getElementById('searchAutocomplete');
  if (searchInput && searchAC && typeof setupAutocomplete === 'function') {
    setupAutocomplete(searchInput, searchAC, s => {
      window.location.href = s.type==='product' ? `product.html?id=${s.id}` : `buyers-category.html?id=${s.id}`;
    });
  }
  const searchMob = document.getElementById('searchInputMobile');
  const searchACMob = document.getElementById('searchAutocompleteMobile');
  if (searchMob && searchACMob && typeof setupAutocomplete === 'function') {
    setupAutocomplete(searchMob, searchACMob, s => {
      window.location.href = s.type==='product' ? `product.html?id=${s.id}` : `buyers-category.html?id=${s.id}`;
    });
  }

  function initBlogSlider() {
    clearInterval(window._blogT);
    let slider = document.querySelector('.blog-cards');
    if (!slider) return;
    const freshSlider = slider.cloneNode(true);
    slider.replaceWith(freshSlider);
    slider = freshSlider;
    const cards = Array.from(slider.querySelectorAll('.blog-card'));
    if (!cards.length) return;
    cards.forEach(card => slider.appendChild(card.cloneNode(true)));
    const width = cards[0].offsetWidth + 16;
    let index = 0, dragging = false, startX = 0, previousTranslate = 0, tid;
    function slide() {
      slider.style.transition = 'transform .5s ease-in-out';
      slider.style.transform = `translateX(-${index * width}px)`;
      if (index >= cards.length) {
        setTimeout(() => {
          slider.style.transition = 'none';
          slider.style.transform = 'translateX(0)';
          index = 0;
        }, 220);
      }
    }
    const tick = () => { index++; slide(); };
    tid = window._blogT = setInterval(tick, 4000);
    const pointerX = event => event.type.includes('mouse') ? event.pageX : (event.touches?.[0]?.clientX || 0);
    slider.addEventListener('mousedown', event => {
      clearInterval(window._blogT);
      startX = pointerX(event);
      dragging = true;
      slider.style.transition = 'none';
    });
    slider.addEventListener('mousemove', event => {
      if (!dragging) return;
      slider.style.transform = `translateX(${previousTranslate + pointerX(event) - startX}px)`;
    });
    slider.addEventListener('mouseup', event => {
      if (!dragging) return;
      dragging = false;
      const movement = parseInt((slider.style.transform || '').match(/-?\d+/)?.[0] || 0) - previousTranslate;
      if (movement < -50) index++;
      else if (movement > 50 && index > 0) index--;
      slide();
      previousTranslate = -index * width;
      tid = window._blogT = setInterval(tick, 4000);
    });
    slider.addEventListener('mouseleave', () => dragging && slider.dispatchEvent(new MouseEvent('mouseup')));
  }

  (function flashScrollBtns() {
    const fc = document.querySelector('.flash-container');
    document.querySelector('.flash-btn.prev')?.addEventListener('click',()=>fc?.scrollBy({left:-200,behavior:'smooth'}));
    document.querySelector('.flash-btn.next')?.addEventListener('click',()=>fc?.scrollBy({left:200,behavior:'smooth'}));
  })();

  (function newsletter() {
    document.getElementById('newsletterForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const msg = document.getElementById('newsletterMessage');
      if(msg) msg.textContent = '✅ Subscribed! Thank you.';
      document.getElementById('newsletterInput').value='';
    });
  })();

  buildFilterDropdown('bestSellingFilterContainer', 'best-selling', () => renderGrid('.best-selling-grid', homeData?.bestSellers || []));
  buildFilterDropdown('newArrivalsFilterContainer', 'new-arrivals', () => renderGrid('.new-arrivals-grid', homeData?.newArrivals || []));
  loadHome().then(() => {
    if (homeData?.sections?.featured_stores !== false) loadBrands();
    if (homeData?.sections?.following_shops !== false) loadFollowedShops();
  });

  window.addEventListener('pageshow', () => {
    syncCartFromStorage();
    loadFollowedShopsThrottled();
  });
  window.addEventListener('focus', () => {
    syncCartFromStorage();
    loadFollowedShopsThrottled();
  });
  window.addEventListener('popstate', syncCartFromStorage);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncCartFromStorage();
      loadFollowedShopsThrottled();
    }
  });
  window.addEventListener('storage', e => {
    if (e.key === 'cart' || e.key === 'marketmix-cart' || e.key === null) syncCartFromStorage();
    if (e.key === 'followedShopsChanged') loadFollowedShopsThrottled();
  });
  window.addEventListener('cartUpdated', syncCartFromStorage);
  window.addEventListener('beforeunload', () => {
    clearInterval(heroTimer);
    clearInterval(flashTimer);
    clearInterval(window._blogT);
  });

  syncCartFromStorage();
  updateCartCount();

  (async function syncWishlist() {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const r = await fetch(`${API}/wishlist`, {headers:{'Authorization':`Bearer ${token}`}});
      if (!r.ok) return;
      const d = await r.json();
      const items = d?.data?.items||[];
      if (items.length) localStorage.setItem('wishlist', JSON.stringify(items.map(i=>({id:i.product_id||i.id,name:i.name||'',price:i.price||0,image:i.main_image_url||i.image||''}))));
    } catch(e) {}
  })();
});
