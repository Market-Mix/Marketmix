// ============================================================
// product-page.js  —  MarketMix Product Page Handler
// Store-scoped: all cart/wishlist/seller requests send
//   - X-Store-Id header
//   - store_id in request body where applicable
// ============================================================

const API_BASE = 'https://marketmix-backend.onrender.com/api';
let productViewTrackingPromise = null;

// ── URL helpers ───────────────────────────────────────────────
function getUrlParams() {
  return new URLSearchParams(window.location.search);
}

// Reads store from ?store= OR ?seller= OR ?storeId= query params
function getStoreIdFromParams() {
  const p = getUrlParams();
  return p.get('store') || p.get('seller') || p.get('storeId') || '';
}

// Resolves store id from product object, falling back to URL param
function getProductStoreId(product = {}) {
  return (
    product.store_id    ||
    product.storeId     ||
    product.store?.id   ||
    product.seller?.store_id ||
    product.seller?.storeId  ||
    product.seller?.id      ||
    product.seller?.seller_id ||
    product.seller?.sellerId  ||
    getStoreIdFromParams() ||
    ''
  );
}

// Builds headers with auth token + X-Store-Id
function scopedHeaders(extra = {}, storeId = getStoreIdFromParams()) {
  const token = localStorage.getItem('token');
  return {
    ...extra,
    ...(token   && { Authorization:  `Bearer ${token}` }),
    ...(storeId && { 'X-Store-Id': storeId }),
  };
}

function storeScopedBody(body = {}, storeId = getStoreIdFromParams()) {
  return {
    ...body,
    store_id: storeId || null,
  };
}

function syncStoreParam(storeId) {
  if (!storeId) return;
  const params = getUrlParams();
  if (params.get('store') === storeId) return;
  params.set('store', storeId);
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}?${params.toString()}${window.location.hash}`
  );
}

// ── Toast ─────────────────────────────────────────────────────
(function initToast() {
  const style = document.createElement('style');
  style.textContent = `
    #mm-toast-container {
      position:fixed;top:20px;right:20px;z-index:99999;
      display:flex;flex-direction:column;gap:10px;pointer-events:none;
    }
    .mm-toast {
      display:flex;align-items:center;gap:10px;
      min-width:280px;max-width:380px;
      padding:14px 18px;border-radius:10px;
      font-family:Inter,system-ui,sans-serif;font-size:14px;font-weight:500;
      color:#fff;box-shadow:0 4px 20px rgba(0,0,0,.18);
      pointer-events:all;animation:mmSlideIn .3s ease forwards;
    }
    .mm-toast.hiding{animation:mmSlideOut .3s ease forwards;}
    .mm-toast-success{background:#16a34a;}
    .mm-toast-error  {background:#dc2626;}
    .mm-toast-warning{background:#d97706;}
    .mm-toast-info   {background:#f97316;}
    .mm-toast-icon {font-size:18px;flex-shrink:0;}
    .mm-toast-close{margin-left:auto;background:none;border:none;color:rgba(255,255,255,.8);cursor:pointer;font-size:16px;padding:0 4px;flex-shrink:0;}
    @keyframes mmSlideIn{from{opacity:0;transform:translateX(40px);}to{opacity:1;transform:translateX(0);}}
    @keyframes mmSlideOut{from{opacity:1;transform:translateX(0);}to{opacity:0;transform:translateX(40px);}}
    .mm-skeleton{
      background:linear-gradient(90deg,#f0f0f0 25%,#e0e0e0 50%,#f0f0f0 75%);
      background-size:200% 100%;animation:mmShimmer 1.4s infinite;border-radius:6px;
    }
    @keyframes mmShimmer{0%{background-position:200% 0;}100%{background-position:-200% 0;}}
    .mm-skeleton-text {height:16px;margin-bottom:8px;}
    .mm-fade-in{animation:mmFadeIn .35s ease forwards;}
    @keyframes mmFadeIn{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:translateY(0);}}
  `;
  document.head.appendChild(style);
  const c = document.createElement('div');
  c.id = 'mm-toast-container';
  document.body.appendChild(c);
})();

function showToast(message, type = 'info', duration = 3500) {
  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  const c = document.getElementById('mm-toast-container');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `mm-toast mm-toast-${type}`;
  t.innerHTML = `<span class="mm-toast-icon">${icons[type]||'ℹ'}</span><span>${message}</span><button class="mm-toast-close">✕</button>`;
  t.querySelector('.mm-toast-close').addEventListener('click', () => dismiss(t));
  c.appendChild(t);
  t._timer = setTimeout(() => dismiss(t), duration);
}
function dismiss(t) {
  clearTimeout(t._timer);
  t.classList.add('hiding');
  setTimeout(() => t.remove(), 300);
}

// ── Skeleton helpers ──────────────────────────────────────────
function skeletonLine(w = '100%') {
  return `<div class="mm-skeleton mm-skeleton-text" style="width:${w}"></div>`;
}

function injectSkeletons() {
  const shopLink = document.getElementById('shop-link');
  if (shopLink) shopLink.innerHTML = skeletonLine('120px');
  const shopRating = document.getElementById('shop-rating');
  if (shopRating) shopRating.innerHTML = skeletonLine('80px');

  const rSec = document.getElementById('reviews-section');
  if (rSec) rSec.innerHTML = `
    <div style="padding:24px 0">
      ${skeletonLine('160px')}${skeletonLine('90%')}${skeletonLine('80%')}${skeletonLine('70%')}
    </div>`;

  ['shop-more-section', 'related-products-section'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.minHeight = '120px';
  });
}

// ── Bootstrap ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  const params     = getUrlParams();
  const productId  = params.get('id');
  const urlStoreId = getStoreIdFromParams();

  if (!productId) { showError('Product ID not found'); return; }

  injectSkeletons();

  let headers = scopedHeaders({ 'Content-Type': 'application/json' }, urlStoreId);

  // Kick off product + reviews in parallel
  const [productResult, reviewsResult] = await Promise.allSettled([
    fetchWithTimeout(`${API_BASE}/products/${productId}`, { headers }),
    fetchWithTimeout(`${API_BASE}/reviews/product/${productId}?${urlStoreId ? `store_id=${urlStoreId}` : ''}`, { headers }),
  ]);

  // Parse product (critical path)
  let product = null;
  let isRealProduct = false;
  if (productResult.status === 'fulfilled') {
    try {
      const j = productResult.value.ok ? await productResult.value.json() : null;
      if (j?.status === 'success' &&
          j.data &&
          String(j.data.id).toLowerCase() === String(productId).toLowerCase()) {
        product = j.data;
        isRealProduct = true;
      }
    } catch (_) {}
  }
  if (!product) product = getMockProduct(productId);

  const urlSelectedSpecs = getSelectedSpecsFromUrl();
  // Only use specifications from URL parameters (explicit context from cart or deep linking)
  // Do NOT automatically load from localStorage for normal navigation
  const initialSelections = urlSelectedSpecs;
  if (Object.keys(initialSelections).length) {
    console.log('Specifications restored from URL parameters', initialSelections);
  }

  // Resolve and persist store id on the product object
  const productStoreId = getProductStoreId(product);
  if (productStoreId && !product.store_id) product.store_id = productStoreId;

  // Render product immediately
  renderProduct(product, initialSelections);
  if (isRealProduct && product.store_id) {
    const button = document.createElement('button');
    button.textContent = 'Is this seller safe?';
    button.style.cssText = 'background:none;border:1px solid #FF7A00;color:#FF7A00;border-radius:8px;padding:6px 10px;cursor:pointer';
    button.onclick = () => window.openSafety({ storeId: product.store_id, question: 'Is this seller safe?' });
    document.getElementById('shop-rating')?.after(button);
  }
  if (productStoreId && !urlStoreId) {
    syncStoreParam(productStoreId);
    Object.assign(headers, scopedHeaders({ 'Content-Type': 'application/json' }, productStoreId));
  }

  setupEventListeners(product);
  updateCartCount();

  // Fire-and-forget: track only a product loaded from the backend.
  if (isRealProduct) {
    const trackingStoreId = product.store_id || product.storeId || product.store?.id || '';
    trackProductView(productId, trackingStoreId);
  }

  // Enrich with reviews (already in-flight)
  enrichWithReviews(product, reviewsResult);

  // Fetch seller using the new stores/public/:storeId endpoint
  // Await so we can fall back to Supabase product_listings if needed
  try {
    await fetchSellerFromBackend(product);
  } catch (_) { /* non-critical */ }

  // Lazy-load below-the-fold sections
  setupLazyLoad(product);
});

// ── Timeout-wrapped fetch ─────────────────────────────────────
function fetchWithTimeout(url, options = {}, ms = 6000) {
  const ctrl = new AbortController();
  const id   = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(id));
}

// ── Try resolving seller/shop name from Supabase `product_listings` table ──
// Try resolving seller/store info from backend endpoints (same source as product data)
function isPlaceholderSellerName(name) {
  if (!name) return true;
  const normalized = String(name).trim();
  if (!normalized) return true;
  return /market\s?mix/i.test(normalized) && /store/i.test(normalized);
}

async function fetchSellerFromBackend(product) {
  if (!product) return;

  const rawSellerName = product.seller?.shop_name || product.seller?.businessName || product.seller?.business_name || product.seller?.name || '';
  const hasRating = product.seller?.rating != null && product.seller?.rating !== '';
  const showImmediateSeller = rawSellerName && !isPlaceholderSellerName(rawSellerName);

  // Render existing seller info immediately, but keep fetching if rating is missing.
  if (product.seller && showImmediateSeller) {
    product.seller.shop_name = formatSellerName(rawSellerName);
    renderSellerInfo(product.seller, getProductStoreId(product));
    if (hasRating) return;
  }

  const storeId = getProductStoreId(product) || product.store_id || product.storeId || null;
  const sellerId = product.seller_id || product.sellerId || product.seller?.id || null;

  // Priority 1: store_id endpoint (most accurate)
  if (storeId) {
    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/seller/stores/public/${storeId}`,
        { headers: scopedHeaders({}, storeId) },
        5000
      );
      if (res && res.ok) {
        const j = await res.json();
        const store = j.data?.store;
        if (store) {
          product.seller = product.seller || {};
          product.seller.id = store.sellerId || store.seller_id || sellerId;
          product.seller.store_id = storeId;
          product.seller.shop_name = formatSellerName(store.businessName || store.business_name || store.name || '');
          product.seller.rating = store.rating || product.seller.rating;
          product.seller.shop_avatar_url = store.storeLogo || store.store_logo_url || '';
          renderSellerInfo(product.seller, storeId);
          return;
        }
      }
    } catch (_) {}
  }

  // Priority 2: seller_id endpoint
  if (sellerId) {
    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/seller/public/${sellerId}`,
        { headers: scopedHeaders({}, storeId) },
        5000
      );
      if (res && res.ok) {
        const j = await res.json();
        const store = j.data?.store;
        if (store) {
          const returnedStoreId = store.storeId || store.store_id;
          if (!storeId || !returnedStoreId || returnedStoreId === storeId) {
            product.seller = product.seller || {};
            product.seller.id = sellerId;
            product.seller.store_id = returnedStoreId || storeId;
            product.seller.shop_name = formatSellerName(store.businessName || store.business_name || store.name || '');
            product.seller.rating = store.rating || product.seller.rating;
            product.seller.shop_avatar_url = store.storeLogo || store.store_logo_url || '';
            renderSellerInfo(product.seller, product.seller.store_id || storeId);
          }
        }
      }
    } catch (_) {}
  }
}

// ── Fetch seller/store profile from public endpoints ──────────────
async function fetchAndRenderSeller(product) {
  const storeId = getProductStoreId(product);
  if (!storeId) return;

  const endpoints = [
    `${API_BASE}/seller/stores/public/${storeId}`,
    `${API_BASE}/seller/public/${storeId}`
  ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, {
        headers: scopedHeaders({}, storeId),
      }, 5000);
      if (!res.ok) continue;

      const data = await res.json();
      const store = data.data?.store;
      if (!store) continue;

      product.seller = {
        id:              store.sellerId || store.seller_id || product.seller_id || product.seller?.id,
        store_id:        store.storeId || store.id || storeId,
        shop_name:       store.businessName || store.business_name || store.name || product.seller?.name,
        rating:          store.rating,
        shop_avatar_url: store.storeLogo || store.avatarUrl || store.store_logo_url || '',
      };
      product.store_id = product.seller.store_id;

      renderSellerInfo(product.seller, storeId);
      return;
    } catch (err) {
      console.warn('Store profile fetch failed for', url, err);
    }
  }
}

function formatSellerName(rawName) {
  if (!rawName) return '';
  const normalized = rawName.trim();
  if (!normalized) return '';
  if (/store$/i.test(normalized)) return normalized;
  return `${normalized} Store`;
}

function renderSellerInfo(seller, storeId) {
  const avatar = document.getElementById('shop-avatar');
  if (avatar) {
    avatar.src = seller?.shop_avatar_url || 'marketplace.png';
    avatar.onerror = () => { avatar.src = 'marketplace.png'; };
    avatar.classList.add('mm-fade-in');
  }

  const shopName = seller ?
    formatSellerName(
      seller.shop_name || seller.businessName || seller.business_name || seller.name ||
      [seller.firstName, seller.lastName].filter(Boolean).join(' ')
    ) : '';

  const link = document.getElementById('shop-link');
  if (link) {
    if (shopName) {
      link.textContent = shopName;
      const resolvedStoreId = storeId || seller?.store_id || seller?.storeId || '';
      const resolvedSellerId = seller?.id || seller?.sellerId || seller?.seller_id || '';

      if (resolvedStoreId) {
        link.href = `./store-id.html?store=${encodeURIComponent(resolvedStoreId)}`;
      } else if (resolvedSellerId) {
        link.href = `./store-id.html?seller=${encodeURIComponent(resolvedSellerId)}`;
      } else {
        link.href = '#';
      }
    } else {
      link.textContent = '';
      link.href = '#';
    }
    link.classList.add('mm-fade-in');
  }

  const shopRating = document.getElementById('shop-rating');
  if (shopRating) {
    shopRating.textContent = seller?.rating
      ? `⭐ ${Number(seller.rating).toFixed(1)} rating` : '';
    shopRating.classList.add('mm-fade-in');
  }
}

// ── Enrich with reviews ───────────────────────────────────────
async function enrichWithReviews(product, reviewsResult) {
  let reviewData = null;
  let loadError = null;
  if (reviewsResult?.status === 'fulfilled') {
    try {
      if (!reviewsResult.value.ok) {
        throw new Error(`Review request failed with status ${reviewsResult.value.status}`);
      }
      const response = await reviewsResult.value.json();
      if (response.status !== 'success' || !Array.isArray(response.data?.reviews)) {
        throw new Error(response.message || 'The review response was invalid.');
      }
      reviewData = response.data;
    } catch (error) {
      loadError = error;
    }
  } else if (reviewsResult?.status === 'rejected') {
    loadError = reviewsResult.reason;
  }

  // Retry with product store context if the initial public request failed.
  if (!reviewData) {
    const storeId = getProductStoreId(product);
    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/reviews/product/${product.id}${storeId ? `?store_id=${storeId}` : ''}`,
        { headers: scopedHeaders({}, storeId) },
        5000
      );
      if (!res.ok) {
        throw new Error(`Review request failed with status ${res.status}`);
      }
      const response = await res.json();
      if (response.status !== 'success' || !Array.isArray(response.data?.reviews)) {
        throw new Error(response.message || 'The review response was invalid.');
      }
      reviewData = response.data;
    } catch (error) {
      loadError = error;
    }
  }

  if (!reviewData) {
    const section = document.getElementById('reviews-section');
    if (!section) return;
    section.innerHTML = `
      <div style="padding:24px;text-align:center;border:1px solid #e2e8f0;border-radius:12px;background:#fff">
        <p style="color:#b91c1c">Product reviews could not be loaded. Please try again.</p>
        <button type="button" id="retry-product-reviews" style="padding:9px 16px;border:0;border-radius:7px;background:#f97316;color:#fff;cursor:pointer">
          Retry
        </button>
      </div>`;
    section.querySelector('#retry-product-reviews').addEventListener('click', () => {
      enrichWithReviews(product, null);
    });
    console.error('Public product reviews failed to load:', loadError);
    return;
  }

  product.reviews      = reviewData.reviews;
  product.review_count = reviewData.pagination?.totalReviews ?? product.reviews.length;
  product.rating       = parseFloat(reviewData.summary?.averageRating) || 0;

  if (typeof createReviews === 'function') {
    const rSec = document.getElementById('reviews-section');
    if (rSec) { rSec.innerHTML = ''; createReviews(product); rSec.classList.add('mm-fade-in'); }
  }
}

// ── Lazy-load below-the-fold ──────────────────────────────────
function setupLazyLoad(product) {
  if (!('IntersectionObserver' in window)) { renderBelowFold(product); return; }
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      obs.unobserve(entry.target);
      renderLazySection(entry.target.id, product);
    });
  }, { rootMargin: '200px 0px' });

  ['shop-more-section', 'related-products-section'].forEach(id => {
    const el = document.getElementById(id);
    if (el) observer.observe(el);
  });
}

function renderLazySection(id, product) {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === 'shop-more-section'        && typeof createShopMore        === 'function') { createShopMore(product);        el.classList.add('mm-fade-in'); }
  if (id === 'related-products-section' && typeof createRelatedProducts === 'function') { createRelatedProducts(product); el.classList.add('mm-fade-in'); }
}

function renderBelowFold(product) {
  if (typeof createShopMore        === 'function') createShopMore(product);
  if (typeof createRelatedProducts === 'function') createRelatedProducts(product);
}

// ── Render product (critical path) ───────────────────────────
function renderProduct(product, initialSelections = {}) {
  document.title = `${product.name} - MarketMix`;

  const rules = (typeof getCategoryRules === 'function')
    ? getCategoryRules(product.category || product.category_name)
    : { displayName: product.category || 'Products' };

  setEl('breadcrumb-category', rules.displayName);
  setEl('breadcrumb-product',  product.name);
  setEl('product-title',       product.name);
  setEl('product-category',    rules.displayName);

  renderSellerInfo(product.seller || (product.business_name || product.businessName ? {
    shop_name: product.business_name || product.businessName,
    rating: product.rating || 0,
    shop_avatar_url: product.main_image_url || '',
    store_id: getProductStoreId(product),
  } : null), getProductStoreId(product));

  // Price
  const basePrice    = Number(product.price) || 0;
  let   displayPrice = basePrice;

  if (product.flash_sale_active && product.flash_sale_discount) {
    displayPrice = basePrice * (100 - Number(product.flash_sale_discount)) / 100;
    const origEl = document.getElementById('original-price');
    if (origEl) { origEl.textContent = `₦${basePrice.toFixed(2)}`; origEl.style.display = 'inline'; }
  } else if (product.effective_price && Number(product.effective_price) < basePrice) {
    displayPrice = Number(product.effective_price);
    const origEl = document.getElementById('original-price');
    if (origEl) { origEl.textContent = `₦${basePrice.toFixed(2)}`; origEl.style.display = 'inline'; }
  }

  setEl('product-price', `₦${displayPrice.toFixed(2)}`);

  // Stock
  const stockEl = document.getElementById('stock-status');
  if (stockEl) {
    const qty = Number(product.stock_quantity);
    const inStock = qty > 0;
    stockEl.innerHTML = inStock
      ? `<span style="color:#22c55e">✓ In Stock (${qty} available)</span>`
      : `<span style="color:#ef4444">✗ Out of Stock</span>`;
    if (!inStock) {
      disableBtn('product-add-to-cart', 'Out of stock');
      disableBtn('product-checkout', 'Out of stock');
      disableBtn('product-add-to-wishlist', 'Out of stock');
    }
  }

  if (product.views) setEl('view-count', product.views);
  setEl('product-description', product.description || 'No description available.');

  if (typeof createImageGallery    === 'function') createImageGallery(product);
  if (product.product_video_url && typeof createProductVideo === 'function') {
    createProductVideo(product);
  }
  if (product.variants?.length && typeof createVariants === 'function') {
    createVariants(product);
  }
  if (typeof createFlashSale       === 'function') createFlashSale(product);
  if (typeof createCategoryOptions === 'function') createCategoryOptions(product, initialSelections);

  if (product.reviews?.length && typeof createReviews === 'function') createReviews(product);

  refreshWishlistButton(product.id);
}

function getSelectedSpecsFromUrl() {
  const params = getUrlParams();
  const raw = params.get('selected_specs') || params.get('selected_specifications') || '';
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    try {
      const parsed = JSON.parse(decodeURIComponent(raw));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }
}

function getCartItemSpecsFromStorage(productId) {
  try {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    if (!Array.isArray(cart)) return {};
    const item = cart.find(i => {
      const pid = i.productId || i.product_id;
      if (pid) return String(pid) === String(productId);
      return String(i.id) === String(productId);
    });
    if (!item) return {};
    return item.selected_specifications || item.specifications || {};
  } catch (_) {
    return {};
  }
}

// ── Event listeners ───────────────────────────────────────────
function setupEventListeners(product) {
  onBtn('product-add-to-cart',     () => addToCart(product));
  onBtn('product-add-to-wishlist', () => handleWishlist(product));
  onBtn('product-checkout',        () => proceedToCheckout(product));

  onBtn('qty-decrease', () => {
    const el = document.getElementById('product-quantity');
    if (el) { const v = parseInt(el.value) || 1; if (v > 1) el.value = v - 1; }
  });
  onBtn('qty-increase', () => {
    const el = document.getElementById('product-quantity');
    if (el) {
      const v = parseInt(el.value) || 1;
      if (v < (product.stock_quantity || 999)) el.value = v + 1;
    }
  });
  setupShareButton(product);
}

function setupShareButton(product) {
  const whatsappBtn = document.getElementById('share-whatsapp');
  const twitterBtn = document.getElementById('share-twitter');
  const facebookBtn = document.getElementById('share-facebook');
  const instagramBtn = document.getElementById('share-instagram');
  const copyBtn = document.getElementById('share-copy');
  if (!whatsappBtn || !twitterBtn || !facebookBtn || !instagramBtn || !copyBtn) return;

  const slug = encodeURIComponent(product.name.trim().replace(/\s+/g, '-').toLowerCase());
  const url = `${window.location.origin}${window.location.pathname}?id=${product.id}&name=${slug}`;
  const shareUrl = `https://marketmix-backend.onrender.com/api/products/share/${product.id}`;
  const text = `Check out ${product.name} on MarketMix!`;

  whatsappBtn.addEventListener('click', () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(text + ' ' + shareUrl)}`, '_blank');
  });

  twitterBtn.addEventListener('click', () => {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`, '_blank');
  });

  facebookBtn.addEventListener('click', () => {
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`, '_blank');
  });

  instagramBtn.addEventListener('click', async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text, url });
        return;
      } catch (_) {
        // user cancelled or not supported
      }
    }

    navigator.clipboard.writeText(shareUrl).then(() => showToast('Link copied! Paste it in Instagram story or bio.', 'success'))
      .catch(() => showToast('Could not copy link', 'error'));
  });

  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(shareUrl).then(() => showToast('Link copied to clipboard!', 'success'))
      .catch(() => showToast('Could not copy link', 'error'));
  });
}


// ── Add to Cart ───────────────────────────────────────────────
// Sends X-Store-Id header + store_id in body to backend
async function addToCart(product) {
  const stockQty = Number(product.stock_quantity) || 0;
  if (stockQty <= 0) {
    showToast('Product is out of stock', 'error');
    return;
  }

  const qtyEl   = document.getElementById('product-quantity');
  const quantity = qtyEl ? (parseInt(qtyEl.value) || 1) : 1;
  const color    = window.productOptions?.color?.() || null;
  const size     = window.productOptions?.size?.()  || null;
  const selectedSpecs = window.productOptions?.selectedSpecifications?.() || {};
  const storeId  = getProductStoreId(product);

  console.log('Selected specifications before add to cart', selectedSpecs);

  const cartPayload = {
    product_id: product.id,
    quantity,
    store_id: storeId || null,
    seller_id: product.seller_id || product.seller?.id || null,
    color,
    size,
    selected_specifications: selectedSpecs,
  };
  console.log('Final cart payload', cartPayload);

  // Determine required specification groups based on rendered option sections
  const requiredGroups = [];
  if (document.getElementById('size-chips')) requiredGroups.push('size');
  if (document.getElementById('color-chips')) requiredGroups.push('color');
  if (document.getElementById('gender-chips')) requiredGroups.push('gender');
  if (document.getElementById('storage-chips')) requiredGroups.push('storage');
  if (document.getElementById('variant-chips')) requiredGroups.push('variant');

  // Validate that all required groups have a selection
  const missing = requiredGroups.filter(g => {
    const v = selectedSpecs[g] || null;
    return v === null || v === undefined || v === '';
  });
  if (missing.length > 0) {
    showToast('Please select all product specifications before adding to cart.', 'warning');
    return;
  }

  // 1. Update local cart immediately (no round-trip needed)
  const cart = JSON.parse(localStorage.getItem('cart') || '[]');
  // Use specifications as part of uniqueness key so different spec combos are separate items
  const specKey = JSON.stringify(selectedSpecs || {});
  const existing = cart.find(i => {
    const pid = i.product_id || i.productId || i.id;
    return String(pid) === String(product.id) && JSON.stringify(i.selected_specifications || i.specifications || {}) === specKey;
  });
  if (existing) {
    existing.quantity += quantity;
    console.log('Cart item updated', existing);
  } else {
    const cartItem = {
      id: product.id, product_id: product.id, productId: product.id, name: product.name,
      price: product.price, image: product.main_image_url,
      quantity, color, size,
      specifications: selectedSpecs,
      selected_specifications: selectedSpecs,
      sellerId: product.seller?.id || product.seller_id || null,
      storeId,
      store_id: storeId || null,
    };
    cart.push(cartItem);
    console.log('Cart item saved', cartItem);
  }
  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartCount();
  window.dispatchEvent(new CustomEvent('cartUpdated'));
  showToast(`${product.name} added to cart!`, 'success');

  // 2. Sync to backend (fire-and-forget — don't block the UI)
  const token = localStorage.getItem('token');
  if (token) {
    fetch(`${API_BASE}/cart/add`, {
      method: 'POST',
      headers: scopedHeaders({ 'Content-Type': 'application/json' }, storeId),
      body: JSON.stringify({
        ...cartPayload,
        ...(window.productOptions?.variant?.()?.sku && { sku: window.productOptions.variant().sku }),
      }),
    }).catch(e => console.warn('Cart sync error:', e));
  }
}

// ── Proceed to Checkout ───────────────────────────────────────
// Same as addToCart but also navigates to checkout
async function proceedToCheckout(product) {
  const stockQty = Number(product.stock_quantity) || 0;
  if (stockQty <= 0) {
    showToast('Product is out of stock', 'error');
    return;
  }

  const qtyEl   = document.getElementById('product-quantity');
  const quantity = qtyEl ? (parseInt(qtyEl.value) || 1) : 1;
  const color    = window.productOptions?.color?.() || null;
  const size     = window.productOptions?.size?.()  || null;
  const selectedSpecs = window.productOptions?.selectedSpecifications?.() || {};
  const storeId  = getProductStoreId(product);

  // Update local cart
  const cart = JSON.parse(localStorage.getItem('cart') || '[]');
  const specKey = JSON.stringify(selectedSpecs || {});
  const existing = cart.find(i =>
    i.id === product.id && JSON.stringify(i.selected_specifications || i.specifications || {}) === specKey
  );
  if (existing) {
    existing.quantity += quantity;
    console.log('Cart item updated', existing);
  }
  else {
    const cartItem = {
      id: product.id, name: product.name,
      price: product.price, image: product.main_image_url,
      quantity, color, size,
      specifications: selectedSpecs,
      selected_specifications: selectedSpecs,
      sellerId: product.seller?.id || product.seller_id || null,
      storeId,
      store_id: storeId || null,
    };
    cart.push(cartItem);
    console.log('Cart item saved', cartItem);
  }
  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartCount();
  window.dispatchEvent(new CustomEvent('cartUpdated'));

  const token = localStorage.getItem('token');
  if (token) {
    // Sync cart then navigate — await so the server cart is up to date at checkout
    try {
      await fetch(`${API_BASE}/cart/add`, {
        method: 'POST',
        headers: scopedHeaders({ 'Content-Type': 'application/json' }, storeId),
        body: JSON.stringify({
          ...storeScopedBody({
            product_id: product.id,
            quantity,
          }, storeId),
          ...(color    && { color }),
          ...(size     && { size }),
          ...(window.productOptions?.variant?.()?.sku && { sku: window.productOptions.variant().sku }),
        }),
      });
    } catch (e) { console.warn('Cart sync error (checkout):', e); }
    window.location.href = './checkout.html';
  } else {
    localStorage.setItem('after_login_redirect', './checkout.html');
    localStorage.setItem('post_login_redirect',  './checkout.html');
    window.location.href = 'login for buyers.html';
  }
}

// ── Wishlist ──────────────────────────────────────────────────
function getAuthRole() {
  return localStorage.getItem('userRole') || null;
}

function getTokenPayload() {
  const token = localStorage.getItem('token');
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => {
      return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    return JSON.parse(jsonPayload);
  } catch (e) {
    console.warn('Could not decode token payload:', e);
    return null;
  }
}

function getTokenRole() {
  const payload = getTokenPayload();
  if (payload?.role) {
    const role = String(payload.role).toLowerCase();
    const current = String(getAuthRole() || '').toLowerCase();
    if (role && role !== current) {
      localStorage.setItem('userRole', role);
    }
    return role;
  }
  return String(getAuthRole() || '').toLowerCase();
}

function isBuyerAccount() {
  return Boolean(localStorage.getItem('token')) && getTokenRole() === 'buyer';
}

function isWishlisted(productId) {
  return JSON.parse(localStorage.getItem('wishlist') || '[]').includes(String(productId));
}
function setWishlisted(productId, value) {
  let list = JSON.parse(localStorage.getItem('wishlist') || '[]');
  if (value) { if (!list.includes(String(productId))) list.push(String(productId)); }
  else        { list = list.filter(id => id !== String(productId)); }
  localStorage.setItem('wishlist', JSON.stringify(list));
}
function refreshWishlistButton(productId) {
  const btn = document.getElementById('product-add-to-wishlist');
  if (!btn) return;
  if (isWishlisted(productId)) {
    btn.textContent    = '❤️ Wishlisted';
    btn.style.background = '#fef2ee';
    btn.style.color      = '#f97316';
  } else {
    btn.textContent    = '❤️ Add to Wishlist';
    btn.style.background = '#fafafa';
    btn.style.color      = '#f97316';
  }
}

async function handleWishlist(product) {
  const stockQty = Number(product.stock_quantity) || 0;
  if (stockQty <= 0) {
    showToast('Product is out of stock', 'error');
    return;
  }

  const btn = document.getElementById('product-add-to-wishlist');
  const token = localStorage.getItem('token');
  const alreadyWishlisted = isWishlisted(product.id);

  if (btn) { btn.disabled = true; btn.textContent = alreadyWishlisted ? 'Removing…' : 'Adding…'; }

  if (!token || !isBuyerAccount()) {
    const tokenRole = getTokenRole();
    if (token && tokenRole !== 'buyer') {
      showToast('Logged in with a seller token. Wishlist stays local until you sign in as a buyer.', 'warning');
    }
    setWishlisted(product.id, !alreadyWishlisted);
    refreshWishlistButton(product.id);
    showToast(alreadyWishlisted ? 'Removed from wishlist' : 'Added to wishlist', alreadyWishlisted ? 'info' : 'success');
    if (btn) btn.disabled = false;
    return;
  }

  try {
    if (alreadyWishlisted) {
      const wRes = await fetch(`${API_BASE}/wishlist`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      if (wRes.ok) {
        const wData = await wRes.json();
        const item = (wData.data?.items || []).find(i => String(i.product_id) === String(product.id));
        if (item) {
          await fetch(`${API_BASE}/wishlist/remove/${item.id}`, {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          });
        }
      }
      setWishlisted(product.id, false);
      showToast('Removed from wishlist', 'info');

      const buyerId = getBuyerId?.();
      if (buyerId && typeof NotificationManager !== 'undefined' && NotificationManager.createWishlistNotification) {
        try {
          await NotificationManager.createWishlistNotification(buyerId, product.name, 'removed');
        } catch (err) {
          console.warn('Wishlist removal notification failed:', err);
        }
      }
    } else {
      const res = await fetch(`${API_BASE}/wishlist/add`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ product_id: product.id })
      });

      if (res.ok || res.status === 200) {
        setWishlisted(product.id, true);
        showToast('Added to wishlist ❤️', 'success');

        const buyerId = getBuyerId?.();
        if (buyerId && typeof NotificationManager !== 'undefined' && NotificationManager.createWishlistNotification) {
          console.log('🔔 handleWishlist: creating direct wishlist notification for', product.name);
          const notification = await NotificationManager.createWishlistNotification(buyerId, product.name);
          if (notification) {
            console.log('✅ handleWishlist: wishlist notification created', notification);
          } else {
            console.warn('⚠️ handleWishlist: wishlist notification creation failed');
          }
        }
      } else {
        const err = await res.json().catch(() => ({}));
        const msg = err.message || '';
        if (res.status === 403 && /seller/i.test(msg)) {
          console.warn('Wishlist endpoint rejected request (seller role). Falling back to local wishlist.');
          setWishlisted(product.id, true);
          showToast('Your auth token appears seller-scoped, so wishlist was saved locally only. Please sign in as a buyer to sync.', 'warning');
        } else {
          showToast(msg || 'Could not update wishlist', 'error');
        }
      }
    }
  } catch (e) {
    console.warn('Wishlist error:', e);
    showToast('Could not update wishlist', 'error');
  } finally {
    if (btn) btn.disabled = false;
    refreshWishlistButton(product.id);
  }
}

// ── Track view (fire-and-forget) ──────────────────────────────
function trackProductView(productId, storeId = getStoreIdFromParams()) {
  if (productViewTrackingPromise || !productId) return productViewTrackingPromise;

  let requestId;
  try {
    requestId = crypto.randomUUID();
  } catch (error) {
    console.warn('Unable to generate product view request ID:', error);
    productViewTrackingPromise = Promise.resolve();
    return productViewTrackingPromise;
  }
  const sendRequest = async (attempt = 0) => {
    try {
      const response = await fetch(`${API_BASE}/products/${encodeURIComponent(productId)}/view`, {
        method: 'POST',
        headers: scopedHeaders({ 'Content-Type': 'application/json' }, storeId),
        body: JSON.stringify({ request_id: requestId }),
      });
      if (response.ok) return;
      if (response.status >= 500 && attempt === 0) return sendRequest(attempt + 1);
      console.warn('Product view was not recorded.');
    } catch (error) {
      if (attempt === 0) return sendRequest(attempt + 1);
      console.warn('Unable to record product view:', error);
    }
  };

  productViewTrackingPromise = sendRequest();
  return productViewTrackingPromise;
}

// ── Cart count ────────────────────────────────────────────────
function updateCartCount() {
  const cart  = JSON.parse(localStorage.getItem('cart') || '[]');
  const count = cart.reduce((s, i) => s + (i.quantity || 0), 0);
  document.querySelectorAll('#mm-cart-count, .cart-count').forEach(el => {
    el.textContent = count;
  });
}

window.addEventListener('storage', function(e) {
  if (e.key === 'cart' || e.key === 'marketmix-cart' || e.key === null) {
    updateCartCount();
  }
});
window.addEventListener('cartUpdated', updateCartCount);

// ── DOM helpers ───────────────────────────────────────────────
function setEl(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
function disableBtn(id, text) {
  const btn = document.getElementById(id);
  if (btn) {
    btn.disabled = true;
    btn.style.opacity = '0.5';
    btn.style.cursor = 'not-allowed';
    btn.style.pointerEvents = 'none';
    btn.setAttribute('aria-disabled', 'true');
    if (typeof text === 'string') btn.textContent = text;
  }
}
function onBtn(id, fn) {
  const btn = document.getElementById(id);
  if (btn) {
    btn.addEventListener('click', e => {
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      fn(e);
    });
  }
}
function showError(message) {
  document.body.innerHTML = `
    <div style="padding:60px 24px;text-align:center;font-family:Inter,sans-serif">
      <div style="font-size:48px;margin-bottom:16px">😕</div>
      <h2 style="color:#ef4444;margin-bottom:8px">${message}</h2>
      <p style="color:#64748b;margin-bottom:24px">We couldn't load this product.</p>
      <a href="../index.html"
         style="display:inline-block;padding:12px 24px;background:#f97316;color:#fff;
                text-decoration:none;border-radius:8px;font-weight:600">
        ← Back to Home
      </a>
    </div>`;
}

// ── Mock fallback ─────────────────────────────────────────────
function getMockProduct(productId) {
  return {
    id: productId,
    name: 'Sample Product',
    description: 'This is a sample product description.',
    price: 49.99,
    category: 'electronics',
    main_image_url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500',
    stock_quantity: 10,
    rating: 4.5,
    review_count: 12,
    seller_id: null,
    store_id: null,
    flash_sale_active: false,
    flash_sale_discount: 0,
    views: 0,
    seller: { id: null, store_id: null, shop_name: 'MarketMix Store', rating: 4.5, shop_avatar_url: '' },
    reviews: [],
    images: [],
    relatedProducts: [],
    sellerProducts: [],
  };
}
